import { angleDiff, clamp } from '@/lib/math/scalar';
import { compose, IDENTITY, type Similarity } from '@/lib/math/similarity';
import { findArmEdges, type ArmEdges } from '@/lib/vision/arm-edges';
import type { FrameSampler, GrayLevel } from '@/lib/vision/frame-sampler';
import { ArmMotion, motionBetween } from './arm-motion';
import { carryHands } from './carry-hands';
import { HandSelector } from './hand-selector';
import { OneEuro } from './one-euro';
import { HAND_LENGTH } from './palm-fit';
import { TurnFilter } from './turn-filter';
import type { HandPreference, HandResult, TrackedHand } from './types';
import { WristGauge } from './wrist-gauge';
import { measureHand, type HandMeasurement, type WristState } from './wrist-pose';

/** what the current pose rests on: hand landmarks, image motion only, or the last known pose */
export type TrackingBasis = 'hand' | 'image' | 'hold';

export interface WristTrackerOptions {
  hand: HandPreference;
  swapSide: boolean;
  /** 0..1 each */
  smoothing: number;
  responsiveness: number;
  /** measure the arm in the image; otherwise the wrist has exactly the expected size */
  autoFit: boolean;
  /** expected wrist: half-width in metres and thickness ratio */
  halfWidth: number;
  thick: number;
}

export interface TrackerFrame {
  pixels: FrameSampler;
  width: number;
  height: number;
  /** milliseconds */
  time: number;
}

/** News from the hand detector, which works in the background and may be some frames behind. */
export interface Detection {
  /** hands found in the last submitted frame; null while the detector is still busy with it */
  result: HandResult | null;
  /** the result belongs to an earlier frame than the one it comes with */
  delayed: boolean;
  /** the detector starts on this frame now */
  submitted: boolean;
}

/** a hand measurement that was used, and whether the pose jumped to it instead of easing */
interface LandmarkFix {
  measured: HandMeasurement;
  jumped: boolean;
}

/** keep the watch on its last pose this long before fading it out */
const HOLD_MS = 500;
/** …but not when it was last seen leaving the frame */
const HOLD_AT_EDGE_MS = 80;
/** …nor when the arm is still there, but showing a side nobody knows */
const HOLD_TURNED_MS = 180;
/** after this long without knowing how the wrist is turned, the next look at the hand starts afresh */
const FORGET_MS = 120;
const FADE_OUT_MS = 350;
const FADE_IN_MS = 150;
/** a landmark jump (in hand lengths) that the image motion contradicts must persist this many frames */
const JUMP = 0.35;
const JUMP_FRAMES = 4;
/** frames with only some other hand in view before switching to it */
const SWITCH_FRAMES = 20;
/** correct the pose by at most this much time at once, so a slow detector does not make it twitch */
const MAX_FIX_S = 0.05;
/**
 * How alike the skin must look to the last view of the hand for the arm not to have turned: coming
 * nearer leaves 0.99, the first degrees of a turn already take it below 0.97. A little less will do
 * if the arm's width fits as well.
 */
const SAME_SKIN = 0.975;
const SIMILAR_SKIN = 0.93;
/** how far the arm's visible width may be off for it to still be seen from the same side */
const WIDTH_TOLERANCE = 1.15;
/** share of the palm that must be in the frame for its landmarks to correct a known pose */
const MIN_TRUST = 0.6;
const MIN_EDGE_QUALITY = 0.35;
/** the same for a direction nothing else points to: folds and furniture make weaker lines than an arm */
const MIN_BENT_QUALITY = 0.65;
/** where else to look for the forearm when the wrist is bent, radians from the expected direction */
const BENDS = [-0.4, 0.4];

/**
 * Follows one wrist. Two sources are fused every frame:
 *
 * - image motion: how the pixels of the forearm moved since the last frame. Precise and without
 *   lag, works when the hand is out of frame, but drifts and cannot find a wrist by itself;
 * - hand landmarks and arm edges: absolute, but noisy, and gone as soon as the fingers leave the
 *   frame.
 *
 * The motion carries the pose and the measurements pull it gently to the truth, so the watch
 * neither jitters nor trails, and stays on when only the wrist is visible.
 */
export class WristTracker {
  state: WristState | null = null;
  basis: TrackingBasis = 'hold';
  /** 0..1, fades instead of switching the watch on and off */
  opacity = 0;
  side: 'left' | 'right' | null = null;
  /** how fast the arm's half-width grows toward the elbow, per unit of length */
  taper = 0.035;
  readonly gauge = new WristGauge();
  /** for the debug overlay */
  hand: TrackedHand | null = null;
  edges: ArmEdges | null = null;

  private readonly motion = new ArmMotion();
  private readonly selector = new HandSelector();
  private readonly turn = new TurnFilter();
  private readonly pitchFilter = new OneEuro();
  private frameWidth = 0;
  private frameHeight = 0;
  private lastTime = 0;
  /** when the detector last had an answer */
  private lastResult = 0;
  /** how the arm has moved since the frame the detector is working on */
  private carry: Similarity = IDENTITY;
  /** and how long ago that was, in seconds */
  private carriedFor = 0;
  /** that frame itself, while there is no wrist yet whose motion could be followed */
  private submitted: GrayLevel[] | null = null;
  private lastGood = 0;
  private atEdge = false;
  /** the arm is followed, but how it is turned is not known */
  private turned = false;
  private jumps = 0;
  private elsewhere = 0;
  /** the palm has been inside the frame since this wrist was picked up */
  private seenWhole = false;
  /** what the arm edges taught us about the landmarks: wrist point → arm centre, in metres… */
  private centreOffset = 0;
  /** …and hand direction → forearm direction, i.e. how far the wrist is bent */
  private bend = 0;

  constructor(private options: WristTrackerOptions) {}

  /** Let go of the wrist and forget its size, e.g. when another camera may show another person. */
  reset() {
    this.release();
    this.opacity = 0;
    this.gauge.reset();
    this.lastTime = this.lastResult = 0;
  }

  /** Let go of the wrist, but remember its size. */
  private release() {
    this.state = null;
    this.hand = null;
    this.edges = null;
    this.side = null;
    this.basis = 'hold';
    this.centreOffset = this.bend = 0;
    this.jumps = this.elsewhere = 0;
    this.seenWhole = false;
    this.carry = IDENTITY;
    this.motion.reset();
    this.selector.reset();
    this.pitchFilter.reset();
  }

  /** wrist cross-section: half-width and half-thickness in metres */
  get size() {
    const { autoFit, halfWidth, thick } = this.options;
    return autoFit ? this.gauge.size : { a: halfWidth, b: halfWidth * thick };
  }

  /** No hand is followed, or it can only be guessed how it is turned: look for it in every way. */
  get searching() {
    return this.state === null || this.lastTime > this.lastGood;
  }

  /** Advance by one new video frame. */
  update(frame: TrackerFrame, { result, delayed, submitted }: Detection, options: WristTrackerOptions) {
    const { pixels, width, height, time } = frame;
    if (width !== this.frameWidth || height !== this.frameHeight) {
      this.reset(); // the pose is in frame pixels
      this.frameWidth = width;
      this.frameHeight = height;
    }
    if (options.hand !== this.options.hand) this.release();
    this.configure(options);
    const dt = elapsed(this.lastTime, time);
    this.lastTime = time;

    const before = this.state;
    const followed = before && this.motion.follow(pixels.previousGray, pixels, before, this.size.a);
    const moved = followed !== null;
    this.carriedFor += dt;
    if (followed) {
      // a turning arm gets narrower, which the pixels alone cannot tell from getting smaller
      this.turn.predict(dt);
      const zoom = followed.pxPerMeter / before.pxPerMeter;
      followed.pxPerMeter = before.pxPerMeter * Math.pow(zoom, this.turn.calm);
      followed.turn = this.turn.angle;
      this.state = followed;
      this.carry = compose(motionBetween(before, followed), this.carry);
    }

    let fix: LandmarkFix | null = null;
    if (result) {
      this.hand = this.pickHand(frame, delayed ? carryHands(result, this.carry, width, height) : result, moved);
      const age = delayed ? this.carriedFor : 0;
      fix = this.hand && this.applyLandmarks(this.hand, frame, elapsed(this.lastResult, time), age, moved);
      this.lastResult = time;
      // a wrist just found in an earlier frame has moved on since
      if (!before && this.state && delayed) {
        this.state = this.motion.follow(this.submitted, pixels, this.state, this.size.a) ?? this.state;
      }
    }
    if (submitted) {
      this.carry = IDENTITY;
      this.carriedFor = 0;
      this.submitted = this.state ? null : pixels.keepGray();
    }
    // between two answers of the detector, the image motion speaks for the hand
    const coasting = !result && moved && this.basis === 'hand';
    const anchored = followed && !fix && !coasting ? this.motion.reanchor(pixels, followed) : null;
    if (anchored) this.state = anchored.state;
    const anchoredScale = anchored?.state.pxPerMeter;
    this.edges = this.state && options.autoFit && (fix || moved) ? this.applyEdges(this.state, pixels, fix, dt) : null;

    // Without the hand, the pose is only known as long as the arm looks as it did when the hand was
    // last seen. Once it has turned, nothing tells by how much: no watch is better than a wrong one.
    const { state } = this;
    const sameSide =
      anchored &&
      anchoredScale &&
      state &&
      (anchored.likeness > SAME_SKIN || (anchored.likeness > SIMILAR_SKIN && this.hasWidth(state.turn, anchoredScale)));
    const sameView = sameSide && this.motion.looksLikeArm(pixels, state);
    this.basis = fix || coasting ? 'hand' : sameView ? 'image' : 'hold';
    if (this.basis === 'hold') {
      // keep up with the arm, but not with its size: while it turns, that cannot be told
      if (before && state && moved) this.state = { ...state, pxPerMeter: before.pxPerMeter };
      else this.state = before;
      this.turned = moved;
    } else if (state) {
      // distance from the wrist to the nearest frame edge, in wrist half-widths; < 0 outside
      const { x, y, pxPerMeter } = state;
      const clearance = Math.min(x, y, width - x, height - y) / (this.size.a * pxPerMeter);
      this.atEdge = clearance < 1;
      if (clearance > -1) this.lastGood = time;
      this.motion.remember(pixels, state, this.size.a, time, this.basis === 'hand');
    }
    this.updateOpacity(time, dt);
  }

  /** Is the visible arm as wide as it should be, turned like this and seen at this scale? */
  private hasWidth(turn: number, pxPerMeter: number) {
    if (!this.edges?.halfWidth) return false;
    const ratio = this.edges.halfWidth / pxPerMeter / this.gauge.visibleHalfWidth(turn);
    return Math.abs(Math.log(ratio)) < Math.log(WIDTH_TOLERANCE);
  }

  private configure(options: WristTrackerOptions) {
    this.options = options;
    this.gauge.setPrior(options.halfWidth, options.thick);
    this.pitchFilter.minCutoff = 4 * Math.pow(0.0625, options.smoothing);
    this.pitchFilter.beta = 0.1 + options.responsiveness;
  }

  private pickHand({ width, height }: TrackerFrame, result: HandResult | null, moved: boolean) {
    const { state } = this;
    const search = state && {
      x: state.x / width,
      y: state.y / height,
      radius: (1.6 * HAND_LENGTH * state.pxPerMeter) / width,
      anywhere: !moved || this.elsewhere > SWITCH_FRAMES,
    };
    const hand = this.selector.pick(result, this.options.hand, search, width / height);
    this.elsewhere = !hand && result?.landmarks.length ? this.elsewhere + 1 : 0;
    return hand;
  }

  /**
   * Pull the pose toward the hand landmarks; null if they are not to be believed.
   * @param interval seconds since the last ones; @param age how long ago these were true
   */
  private applyLandmarks(
    hand: TrackedHand,
    { width, height, time }: TrackerFrame,
    interval: number,
    age: number,
    moved: boolean,
  ): LandmarkFix | null {
    const { state } = this;
    const { swapSide, smoothing, responsiveness } = this.options;
    const m = measureHand(hand, width, height, swapSide);
    // Landmarks outside the frame are guesses. They are good enough to start from when the wrist is
    // shown close up, but after a proper look at the hand the image motion knows better.
    if (m.trust >= MIN_TRUST) this.seenWhole = true;
    else if (this.seenWhole || m.trust === 0) return null;
    const side = hand.realRight ? 'right' : 'left';
    if (!state || (!moved && time - this.lastGood > FORGET_MS) || time - this.lastGood > 2 * FORGET_MS) {
      this.side = side;
      this.turn.start(m.turn);
      this.state = { ...m, pitch: this.pitchFilter.filter(m.pitch, time) };
      return { measured: m, jumped: true };
    }

    // where the landmarks put the arm's centre line, given what its edges taught us
    const angle = m.angle + this.bend;
    const shift = this.centreOffset * m.pxPerMeter;
    const dx = m.x - Math.sin(angle) * shift - state.x;
    const dy = m.y + Math.cos(angle) * shift - state.y;
    const error = Math.hypot(dx, dy) / (HAND_LENGTH * state.pxPerMeter);
    const jumped = error > JUMP;
    if (!jumped) this.jumps = 0;
    else if (moved && ++this.jumps < JUMP_FRAMES) return null;

    const base = 0.5 * Math.pow(0.1, smoothing);
    const urgency = Math.min(1, (error / 0.2) ** 2) * responsiveness;
    let gain = (base + (0.7 - base) * urgency) * m.trust;
    if (!moved) gain = Math.max(gain, 0.6); // nothing else to go by
    if (jumped) gain = 1;
    const k = perFrame(gain, Math.min(interval, MAX_FIX_S));
    state.x += dx * k;
    state.y += dy * k;
    state.angle += angleDiff(angle, state.angle) * k;
    state.pxPerMeter *= Math.pow(m.pxPerMeter / state.pxPerMeter, k);
    state.pitch = this.pitchFilter.filter(m.pitch, time);

    if (this.turn.observe(m.turn, age, interval, smoothing)) this.side = side;
    state.turn = this.turn.angle;
    return { measured: m, jumped };
  }

  /** Centre the pose on the visible arm, align it with the forearm, and learn the wrist's size. */
  private applyEdges(state: WristState, pixels: FrameSampler, fix: LandmarkFix | null, dt: number) {
    const expected = this.gauge.visibleHalfWidth(state.turn);
    const found = this.searchEdges(state, pixels, expected);
    if (!found) return null;

    const { edges, angle } = found;
    const k = perFrame(fix?.jumped ? 0.8 : 0.3 - 0.2 * this.options.smoothing, dt) * edges.quality;
    state.x += Math.sin(angle) * edges.offset * k;
    state.y -= Math.cos(angle) * edges.offset * k;
    state.angle += angleDiff(angle + Math.atan(edges.slope), state.angle) * k;

    if (edges.halfWidth === null) return edges; // one side only: it places the arm but cannot size it
    this.taper += (clamp(edges.taper, 0, 0.2) - this.taper) * 0.1 * k;
    const width = edges.halfWidth / state.pxPerMeter;
    const { confidence, size } = this.gauge;
    if (confidence === 1) {
      const { a, b } = size;
      this.turn.observeOutline(clamp((width ** 2 - b ** 2) / (a ** 2 - b ** 2), 0, 1), dt);
      state.turn = this.turn.angle;
    }
    const { calm } = this.turn;
    if (fix) {
      const m = fix.measured;
      const across = Math.cos(state.angle) * (state.y - m.y) - Math.sin(state.angle) * (state.x - m.x);
      this.centreOffset = clamp(across / m.pxPerMeter, -0.03, 0.03);
      this.bend = clamp(angleDiff(state.angle, m.angle), -1.2, 1.2);
      if (m.trust === 1) this.gauge.add(width, state.turn, edges.quality * calm);
    }
    // The wrist does not change size, so once it is known its visible width tells how close the arm
    // is: steadier than the landmarks at an angle, and all there is without them. But not while it
    // turns, when the width changes for another reason.
    const now = this.gauge.visibleHalfWidth(state.turn);
    if (fix || this.basis !== 'hold') state.pxPerMeter *= Math.pow(clamp(width / now, 0.8, 1.25), k * confidence * calm);
    return edges;
  }

  /**
   * Look for the forearm where it should be. If its two sides are not there, the wrist may be bent
   * further than known: look to either side, and only then settle for a single side straight ahead.
   */
  private searchEdges(state: WristState, pixels: FrameSampler, halfWidth: number) {
    const look = (bend: number, minQuality: number) => {
      const angle = state.angle + bend;
      const edges = findArmEdges(pixels, {
        x: state.x,
        y: state.y,
        ex: -Math.cos(angle),
        ey: -Math.sin(angle),
        halfWidth: halfWidth * state.pxPerMeter,
        reach: HAND_LENGTH * state.pxPerMeter,
        tolerance: 0.25 - 0.07 * this.gauge.confidence,
      });
      return edges && edges.quality >= minQuality ? { edges, angle } : null;
    };
    const straight = look(0, MIN_EDGE_QUALITY);
    if (straight && straight.edges.halfWidth !== null) return straight;
    let bent: typeof straight = null;
    for (const bend of BENDS) {
      const found = look(bend, MIN_BENT_QUALITY);
      if (found && found.edges.halfWidth !== null && (!bent || found.edges.quality > bent.edges.quality)) bent = found;
    }
    return bent ?? straight;
  }

  private updateOpacity(time: number, dt: number) {
    const show = this.state !== null && time - this.lastGood < (this.atEdge ? HOLD_AT_EDGE_MS : this.turned ? HOLD_TURNED_MS : HOLD_MS);
    this.opacity = clamp(this.opacity + dt * 1000 * (show ? 1 / FADE_IN_MS : -1 / FADE_OUT_MS), 0, 1);
    if (!show && this.opacity === 0) this.release();
  }
}

/** seconds between two frames, within reason; a 30 fps frame when there is no earlier one */
const elapsed = (from: number, to: number) => (from ? clamp((to - from) / 1000, 0.001, 0.25) : 1 / 30);

/** a blend factor quoted for 30 fps, converted to the real frame time */
const perFrame = (k: number, dt: number) => 1 - Math.pow(1 - Math.min(k, 0.999), dt * 30);
