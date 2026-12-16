import { angleDiff, clamp } from '@/lib/math/scalar';
import { compose, IDENTITY, type Similarity } from '@/lib/math/similarity';
import { findArmEdges, type ArmEdges } from '@/lib/vision/arm-edges';
import type { FrameSampler, GrayLevel } from '@/lib/vision/frame-sampler';
import { SkinRoll, type ArmView } from '@/lib/vision/skin-roll';
import { ArmMotion, motionBetween } from './arm-motion';
import { carryHands } from './carry-hands';
import { HandSelector } from './hand-selector';
import { OneEuro } from './one-euro';
import { HAND_LENGTH } from './palm-fit';
import { TurnFilter, type SeenTurn } from './turn-filter';
import type { HandPreference, HandResult, TrackedHand, WristSpot } from './types';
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
/** …and longer while the arm itself is in plain view and does not turn */
const HOLD_ARM_MS = 1500;
/** …but not when it was last seen leaving the frame */
const HOLD_AT_EDGE_MS = 80;
/** …nor when the arm is seen turning, and nothing tells how far */
const HOLD_TURNED_MS = 110;
/** after this long without knowing how the wrist is turned, the next look at the hand starts afresh */
const FORGET_MS = 120;
const FADE_OUT_MS = 350;
const FADE_TURNED_MS = 100;
const FADE_IN_MS = 150;
/** …and back in sooner when it was gone for less than this: a blink should be as short as it can */
const BLINK_MS = 400;
const FADE_BACK_MS = 60;
/** a landmark jump (in hand lengths) that the image motion contradicts must persist this long, seconds */
const JUMP = 0.35;
/** a hand recognised this well is there */
const CLEAR_SCORE = 0.9;
const JUMP_S = 0.13;
/** …and one in size (logarithm) even longer: imagined hands are persistent */
const RESIZED = 0.35;
const RESIZED_S = 0.6;
/** the visible width may make the watch smaller by no more than this while the hand is not seen, logarithm */
const MAX_SHRINK = 0.08;
/** bend of the wrist, in radians, at which the hand's slope still tells a third about the forearm's */
const TELLING_BEND = 0.5;
/** steepest slope of the forearm into the picture; a measured steeper one is an error */
const MAX_PITCH = 0.5;
/** a hand pointing this much elsewhere than the forearm should, radians, means that the wrist bends */
const BENDING = 0.3;
/** it may be straight after all: up to this far off, if the edges are nearly as clear there */
const MAX_UNBEND = 1.2;
const STRAIGHTER = 0.9;
/** no wrist bends further than this */
const MAX_BEND = 1.6;
/** an arm that seems to get smaller or bigger faster than this is turning; logarithm per second */
const MAX_ZOOM_RATE = 1.5;
/** how long the bend of the wrist is remembered without seeing the arm's edges, seconds */
const LESSON_S = 0.7;
/** for this long after it was last seen, the arm is taken to point where it did */
const ARM_STAYS_MS = 350;
/** a lost wrist is looked for where it was for this long */
const REMEMBER_MS = 1500;
/** frames with only some other hand in view before switching to it */
const SWITCH_FRAMES = 20;
/** correct the pose by at most this much time at once, so a slow detector does not make it twitch */
const MAX_FIX_S = 0.05;
/**
 * How alike the skin must look to the last view of the hand for the arm not to have turned: coming
 * nearer or bending the hand leaves 0.98, a turn soon takes it below 0.97. A little less will do
 * if the arm's width fits as well.
 */
const SAME_SKIN = 0.98;
const SIMILAR_SKIN = 0.97;
/** below this, the arm has certainly turned; it also has when its skin goes round this fast, radians per second */
const OTHER_SKIN = 0.93;
const TURNING_RATE = 3.5;
/** the last view of the hand cannot be the present one if the arm has turned this far since, radians */
const MAX_RECALLED_TURN = 0.35;
/** …or is this far from where the image motion has it, hand lengths */
const MAX_RECALLED_SHIFT = 0.06;
/** how far the arm's visible width may be off for it to still be seen from the same side */
const WIDTH_TOLERANCE = 1.15;
/** without the hand, the rotation is followed by the skin while it is at least this certain… */
const FOLLOWED_SKIN = 0.2;
/** …and the error that has added up is below this, radians: so much per radian turned and per second */
const MAX_DRIFT = 0.5;
const DRIFT_PER_TURN = 0.15;
const DRIFT_PER_S = 0.1;
/** a hand that is no good for the position still confirms the rotation if it agrees this well, radians */
const CONFIRMS = 0.7;
/** share of the palm that must be in the frame for its landmarks to correct a known pose */
const MIN_TRUST = 0.6;
const MIN_EDGE_QUALITY = 0.35;
/** the same for a direction nothing else points to: folds and furniture make weaker lines than an arm */
const MIN_BENT_QUALITY = 0.65;
/** …but as long as the forearm has not been seen at all, the hand's direction is no better a guess */
const MIN_FRESH_QUALITY = 0.4;
const UNMEASURED = 0.3;
/** how fast an arm may widen toward the elbow: seen from the side, and with the elbow near the camera */
const TAPERS = [0.04, 0.22];
/** where else to look for the forearm when the wrist is bent, radians from the expected direction */
const BENDS = [-0.2, 0.2, -0.4, 0.4, -0.6, 0.6];
/** …and when the pose slipped sideways in a fast movement, in half-widths of the arm */
const SLIPS = [-0.4, 0.4];
/** the pose is corrected at once, not gently, when it is this far off the edges (share of the half-width) */
const EDGE_MISS = 0.25;
/** the hand's wrist point is never farther from the middle of the arm than this, in visible half-widths */
const MAX_ASIDE = 0.65;
/** …and this much more per radian that the wrist is bent */
const MAX_ASIDE_BENT = 0.5;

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
  private readonly skin = new SkinRoll();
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
  /** that frame itself, while there is no wrist yet whose motion could be followed */
  private submitted: GrayLevel[] | null = null;
  private lastGood = 0;
  /** the last pose that did not just rest on the one before, and when that was */
  private known: WristState | null = null;
  private knownAt = 0;
  /** where the forearm pointed when it was last in plain view, and when that was */
  private armAngle = 0;
  private armSeenAt = -Infinity;
  private atEdge = false;
  /** the arm has been seen turning, but how far is not known */
  private turned = false;
  private confirmed = false;
  /** the arm is followed, and still looks like one */
  private armInView = false;
  private hiddenAt = -Infinity;
  /** for how long the pose has not been known, milliseconds of looking */
  private unseen = 0;
  /** how far off `turn` may be by now, radians: grows while only the skin tells it */
  private drift = 0;
  private jumpedFor = 0;
  private resizedFor = 0;
  /** how much the visible width alone has changed the size since the hand was last seen, logarithm */
  private resizedBy = 0;
  private elsewhere = 0;
  /** the palm has been inside the frame since this wrist was picked up */
  private seenWhole = false;
  /** what the arm edges taught us about the landmarks: wrist point → arm centre, in metres… */
  private centreOffset = 0;
  /** …and hand direction → forearm direction, i.e. how far the wrist is bent */
  private bend = 0;
  /** 0..1: how lately both edges of the arm were seen, and with them its direction and width */
  private measured = 0;

  constructor(private options: WristTrackerOptions) {}

  /** Let go of the wrist and forget its size, e.g. when another camera may show another person. */
  reset() {
    this.release();
    this.opacity = 0;
    this.gauge.reset();
    this.lastTime = this.lastResult = 0;
    this.known = null;
    this.selector.reset();
  }

  /** Let go of the wrist, but remember its size. */
  private release() {
    this.state = null;
    this.hand = null;
    this.edges = null;
    this.side = null;
    this.basis = 'hold';
    this.centreOffset = this.bend = this.measured = 0;
    this.jumpedFor = this.elsewhere = 0;
    this.seenWhole = false;
    this.carry = IDENTITY;
    this.motion.reset();
    this.skin.reset();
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

  /** Where the wrist is, or was a moment ago: the detector looks there once more. */
  get spot(): WristSpot | null {
    const { remembered } = this;
    return remembered && { ...remembered, halfWidth: this.size.a * remembered.pxPerMeter };
  }

  /** The last pose that was known, if that is not long ago. */
  private get remembered() {
    return this.known && this.lastTime - this.knownAt < REMEMBER_MS ? this.known : null;
  }

  /** Advance by one new video frame. */
  update(frame: TrackerFrame, { result, delayed, submitted }: Detection, options: WristTrackerOptions) {
    const { pixels, width, height, time } = frame;
    if (width !== this.frameWidth || height !== this.frameHeight) {
      this.reset(); // the pose is in frame pixels
      this.frameWidth = width;
      this.frameHeight = height;
    }
    if (options.hand !== this.options.hand) {
      this.release();
      this.known = null;
    }
    this.configure(options);
    const dt = elapsed(this.lastTime, time);
    this.lastTime = time;

    const before = this.state;
    const followed = before && this.motion.follow(pixels.previousGray, pixels, before, this.size.a, this.bend);
    const moved = followed !== null;
    /** what the skin says about the rotation since the last frame */
    let rolled: SeenTurn | null = null;
    if (followed) {
      const seen = this.skin.measure(pixels, this.armView(followed), this.turn.rate * dt);
      rolled = seen && { by: this.gauge.turnedBy(before.turn, seen.roll), certainty: seen.certainty };
      this.turn.predict(dt, rolled);
      // a turning arm gets narrower, which the pixels alone cannot tell from getting smaller
      const zoom = Math.log(followed.pxPerMeter / before.pxPerMeter);
      const fastest = MAX_ZOOM_RATE * dt;
      followed.pxPerMeter = before.pxPerMeter * Math.exp(fastest * Math.tanh(zoom / fastest) * this.turn.calm);
      followed.turn = this.turn.angle;
      this.state = followed;
      this.carry = compose(motionBetween(before, followed), this.carry);
    }

    let fix: LandmarkFix | null = null;
    if (result) {
      this.hand = this.pickHand(frame, delayed ? carryHands(result, this.carry, width, height) : result, moved);
      fix = this.hand && this.applyLandmarks(this.hand, frame, elapsed(this.lastResult, time), delayed, moved);
      this.lastResult = time;
      // a wrist just found in an earlier frame has moved on since
      if (!before && this.state && delayed) {
        this.state = this.motion.follow(this.submitted, pixels, this.state, this.size.a) ?? this.state;
      }
    }
    if (submitted) {
      this.carry = IDENTITY;
      this.turn.mark();
      this.submitted = this.state ? null : pixels.keepGray();
    }
    // between two answers of the detector, the image motion speaks for the hand
    const coasting = !result && moved && this.basis === 'hand';
    const recalled = followed && !fix && !coasting ? this.motion.reanchor(pixels, followed) : null;
    const anchored = recalled && this.isPlausible(recalled, followed!) ? recalled : null;
    if (anchored) this.state = anchored.state;
    const asRecalled = anchored && { ...anchored.state };
    this.edges = this.state && options.autoFit && (fix || moved) ? this.applyEdges(this.state, pixels, fix, dt) : null;
    if (asRecalled && this.state) this.motion.amend(asRecalled, this.state);
    if (this.edges?.halfWidth) this.measured = 1;
    else {
      // what the edges taught about this pose grows stale while they cannot be seen
      const keep = Math.exp(-dt / LESSON_S);
      this.bend *= keep;
      this.centreOffset *= keep;
      this.measured *= keep;
    }

    // Without the hand, the pose is only known as long as the arm looks as it did when the hand was
    // last seen, or its skin was seen turning all the way since. Once that is lost, nothing tells how
    // it is turned: no watch is better than a wrong one.
    const { state } = this;
    const sameSide =
      anchored &&
      asRecalled &&
      state &&
      (anchored.likeness > SAME_SKIN || (anchored.likeness > SIMILAR_SKIN && this.hasWidth(state.turn, asRecalled.pxPerMeter)));
    const isArm = !fix && !coasting && state && this.motion.looksLikeArm(pixels, state);
    const sameView = sameSide && isArm;
    this.armInView = moved && isArm === true && this.edges !== null;
    const confirmed = isArm && this.confirmsTurn(state.turn, frame, result !== null);
    if (fix || coasting || sameView || confirmed) this.drift = 0;
    else if (rolled && rolled.certainty > FOLLOWED_SKIN) this.drift += DRIFT_PER_TURN * Math.abs(rolled.by) + DRIFT_PER_S * dt;
    else this.drift = Infinity;
    if (sameView) state.turn = this.turn.settle(anchored.turn);
    this.basis = fix || coasting ? 'hand' : sameView || (isArm && this.drift < MAX_DRIFT) ? 'image' : 'hold';
    if (this.basis === 'hold') {
      // keep up with the arm, but not with its size: while it turns, that cannot be told
      if (before && state && moved) this.state = { ...state, pxPerMeter: before.pxPerMeter };
      else this.state = before;
      const turning =
        (recalled && recalled.likeness < OTHER_SKIN) ||
        Math.max(Math.abs(rolled?.by ?? 0) / dt, Math.abs(this.turn.rate)) > TURNING_RATE;
      this.turned ||= moved && turning;
    } else if (state) {
      this.turned = false;
      // distance from the wrist to the nearest frame edge, in wrist half-widths; < 0 outside
      const { x, y, pxPerMeter } = state;
      const clearance = Math.min(x, y, width - x, height - y) / (this.size.a * pxPerMeter);
      this.atEdge = clearance < 1;
      if (clearance > -1) this.lastGood = time;
      this.motion.remember(pixels, state, this.size.a, time, this.basis === 'hand', this.bend);
    }
    if (this.state) {
      const view = this.armView(this.state);
      this.skin.remember(pixels, view);
      if (this.basis !== 'hold') {
        this.known = { ...this.state };
        this.knownAt = time;
      }
      if (this.basis !== 'hold' || this.armInView) {
        this.armAngle = this.state.angle;
        this.armSeenAt = time;
      }
    }
    this.updateOpacity(dt);
  }

  /**
   * Does the hand in view, though refused as a guide because it is cut off by the frame or out of place,
   * agree with how the wrist is taken to be turned? Its word holds until the detector's next one.
   */
  private confirmsTurn(turn: number, { width, height }: TrackerFrame, news: boolean) {
    if (news) {
      const seen = this.hand && measureHand(this.hand, width, height, this.options.swapSide).turn;
      this.confirmed = seen !== null && Math.abs(angleDiff(seen, turn)) < CONFIRMS;
    }
    return this.confirmed;
  }

  /** May the arm be back at (or still in) the pose it was remembered in, going by how it moved since? */
  private isPlausible({ state, turn }: { state: WristState; turn: number }, followed: WristState) {
    if (Math.abs(Math.log(state.pxPerMeter / followed.pxPerMeter)) > Math.log(WIDTH_TOLERANCE)) return false;
    // smooth skin looks the same a little further along the arm
    if (Math.hypot(state.x - followed.x, state.y - followed.y) > MAX_RECALLED_SHIFT * HAND_LENGTH * followed.pxPerMeter) return false;
    return this.drift === Infinity || Math.abs(angleDiff(turn, followed.turn)) < MAX_RECALLED_TURN + this.drift;
  }

  /** The forearm as it appears in the image. */
  private armView({ x, y, angle, turn, pxPerMeter }: WristState): ArmView {
    return {
      x,
      y,
      angle,
      halfWidth: this.gauge.visibleHalfWidth(turn) * pxPerMeter,
      fullHalfWidth: this.size.a * pxPerMeter,
    };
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
    const near = this.state ?? this.remembered;
    const search = near && {
      x: near.x / width,
      y: near.y / height,
      radius: (1.6 * HAND_LENGTH * near.pxPerMeter) / width,
      anywhere: !moved || this.elsewhere > SWITCH_FRAMES,
    };
    const hand = this.selector.pick(result, this.options.hand, search, width / height);
    this.elsewhere = !hand && result?.landmarks.length ? this.elsewhere + 1 : 0;
    return hand;
  }

  /**
   * Pull the pose toward the hand landmarks; null if they are not to be believed.
   * @param interval seconds since the last ones; @param delayed they belong to an earlier frame
   */
  private applyLandmarks(
    hand: TrackedHand,
    { width, height, time }: TrackerFrame,
    interval: number,
    delayed: boolean,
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
    // the whole hand is back in view after a while: believe it at once, whatever was thought meanwhile
    const back = this.basis !== 'hand' && m.trust === 1 && !hand.mislabelled;
    const found = back && state !== null && (this.drift === Infinity || (hand.score > CLEAR_SCORE && this.contradicts(state, m)));
    if (!state || found || (!moved && time - this.lastGood > FORGET_MS) || time - this.lastGood > 2 * FORGET_MS) {
      // the detector's first look after losing the hand is its worst: no new start from a doubtful one
      const known = this.knownNear(m);
      if ((state || known) && hand.mislabelled) return null;
      this.side = side;
      this.turn.start(m.turn);
      this.state = { ...m, pitch: this.pitchFilter.filter(m.pitch, time) };
      // a hand that points elsewhere than the arm did a moment ago has bent, the arm is still the same
      const bent = known && time - this.armSeenAt < ARM_STAYS_MS ? angleDiff(this.armAngle, m.angle) : 0;
      if (Math.abs(bent) > BENDING && Math.abs(bent) < MAX_BEND) {
        this.state.angle = this.armAngle;
        this.bend = bent;
        this.measured = 1;
      }
      return { measured: m, jumped: true };
    }

    // where the landmarks put the arm's centre line, given what its edges taught us
    const angle = m.angle + this.bend;
    const shift = this.centreOffset * m.pxPerMeter;
    const dx = m.x - Math.sin(angle) * shift - state.x;
    const dy = m.y + Math.cos(angle) * shift - state.y;
    const error = Math.hypot(dx, dy) / (HAND_LENGTH * state.pxPerMeter);
    // a hand of another size than a moment ago, while the picture did not zoom, is not there at all
    const resized = Math.abs(Math.log(m.pxPerMeter / state.pxPerMeter)) > RESIZED;
    this.resizedFor = resized && moved && this.gauge.confidence > 0.5 ? this.resizedFor + interval : 0;
    if (this.resizedFor > 0 && this.resizedFor < RESIZED_S) return null;
    const jumped = error > JUMP;
    if (!jumped) this.jumpedFor = 0;
    else if (moved) {
      // only a whole hand, seen for what it is, may take the watch far away
      if (m.trust < 1 || hand.mislabelled) return null;
      this.jumpedFor += interval;
      if (this.jumpedFor < JUMP_S) return null;
    }

    const base = 0.5 * Math.pow(0.1, smoothing);
    const urgency = Math.min(1, (error / 0.2) ** 2) * responsiveness;
    // the more of the palm is cut off, the more its landmarks are guesswork, the visible ones included
    let gain = (base + (0.7 - base) * urgency) * m.trust ** 3;
    if (!moved) gain = Math.max(gain, 0.6); // nothing else to go by
    if (jumped) gain = 1;
    const k = perFrame(gain, Math.min(interval, MAX_FIX_S));
    state.x += dx * k;
    state.y += dy * k;
    // The edges know the arm better than the hand does: while they are in sight, a hand that points
    // elsewhere is a bending wrist, and one that looks bigger or smaller is a misjudged one.
    const off = angleDiff(angle, state.angle);
    const bending = this.measured * (1 - Math.exp(-((off / BENDING) ** 2)));
    state.angle += off * k * (1 - bending);
    const misjudged = this.measured * this.gauge.confidence;
    state.pxPerMeter *= Math.pow(m.pxPerMeter / state.pxPerMeter, k * (1 - 0.7 * misjudged));

    // The more the wrist is bent, the less the slope of the hand says about that of the forearm.
    const telling = Math.exp(-((this.bend / TELLING_BEND) ** 2));
    state.pitch = this.pitchFilter.filter(clamp(m.pitch, -MAX_PITCH, MAX_PITCH) * telling, time);
    if (!hand.mislabelled) {
      this.turn.observe(m.turn, delayed, interval, smoothing, hand.score);
      this.side = side;
    }
    state.turn = this.turn.angle;
    return { measured: m, jumped };
  }

  /** Are the hand and the pose so far apart that one of them must be wrong? */
  private contradicts(state: WristState, m: HandMeasurement) {
    const apart = Math.hypot(m.x - state.x, m.y - state.y) / (HAND_LENGTH * state.pxPerMeter);
    return apart > JUMP / 2 || Math.abs(angleDiff(m.turn, state.turn)) > 2 * MAX_RECALLED_TURN;
  }

  /** The last known pose, if this hand can belong to it. */
  private knownNear({ x, y }: HandMeasurement) {
    const known = this.remembered;
    return known && Math.hypot(x - known.x, y - known.y) < HAND_LENGTH * known.pxPerMeter ? known : null;
  }

  /** Centre the pose on the visible arm, align it with the forearm, and learn the wrist's size. */
  private applyEdges(state: WristState, pixels: FrameSampler, fix: LandmarkFix | null, dt: number) {
    const expected = this.gauge.visibleHalfWidth(state.turn);
    const found = this.searchEdges(state, pixels, expected, fix);
    if (!found) return null;

    const { edges, angle } = found;
    const { smoothing, responsiveness } = this.options;
    const gentle = 0.3 - 0.2 * smoothing;
    /** `miss`: how far off the pose is, as a share of the half-width */
    const gain = (miss: number) => {
      const urgency = Math.min(1, (miss / EDGE_MISS) ** 2) * responsiveness;
      return perFrame(fix?.jumped ? 0.8 : gentle + (0.8 - gentle) * urgency, dt) * edges.quality;
    };
    const k = gain(Math.abs(edges.offset) / (expected * state.pxPerMeter));
    state.x += Math.sin(angle) * edges.offset * k;
    state.y -= Math.cos(angle) * edges.offset * k;
    state.angle += angleDiff(angle + Math.atan(edges.slope), state.angle) * k;

    if (edges.halfWidth === null) return edges; // one side only: it places the arm but cannot size it
    this.taper += (clamp(edges.taper, 0, 0.35) - this.taper) * 0.1 * gentle * edges.quality;
    const width = edges.halfWidth / state.pxPerMeter;
    const { confidence } = this.gauge;
    const { calm } = this.turn;
    if (fix) {
      const m = fix.measured;
      const across = Math.cos(state.angle) * (state.y - m.y) - Math.sin(state.angle) * (state.x - m.x);
      this.centreOffset = clamp(across / m.pxPerMeter, -0.03, 0.03);
      this.bend = clamp(angleDiff(state.angle, m.angle), -MAX_BEND, MAX_BEND);
      if (m.trust === 1) this.gauge.add(width, state.turn, edges.quality * calm);
    }
    // The wrist does not change size, so once it is known its visible width tells how close the arm
    // is: steadier than the landmarks at an angle, and all there is without them. But not while it
    // turns, when the width changes for another reason.
    const now = this.gauge.visibleHalfWidth(state.turn);
    if (fix || this.basis !== 'hold') {
      const misfit = clamp(width / now, 0.8, 1.25);
      const change = Math.log(misfit) * gain(Math.abs(Math.log(misfit))) * confidence * calm;
      // without the hand, the arm may look narrower because it has turned unseen, not because it is farther
      if (fix) this.resizedBy = 0;
      const allowed = Math.max(change, -MAX_SHRINK - this.resizedBy);
      if (!fix) this.resizedBy += allowed;
      state.pxPerMeter *= Math.exp(fix ? change : allowed);
    }
    return edges;
  }

  /**
   * Look for the forearm where it should be. If its two sides are not there, it may widen differently,
   * the pose may have slipped off it, or the wrist may be bent further than known: try that, and only
   * then settle for a single side.
   */
  private searchEdges(state: WristState, pixels: FrameSampler, halfWidth: number, fix: LandmarkFix | null) {
    const look = (bend: number, slip: number, taper: number, minQuality: number) => {
      const angle = state.angle + bend;
      const aside = slip * halfWidth * state.pxPerMeter;
      const edges = findArmEdges(pixels, {
        x: state.x + Math.sin(angle) * aside,
        y: state.y - Math.cos(angle) * aside,
        ex: -Math.cos(angle),
        ey: -Math.sin(angle),
        halfWidth: halfWidth * state.pxPerMeter,
        taper,
        reach: HAND_LENGTH * state.pxPerMeter,
        tolerance: 0.25 - 0.07 * this.gauge.confidence,
      });
      if (!edges || edges.quality < minQuality) return null;
      const offset = edges.offset + aside;
      if (fix) {
        // a shadow or the edge of a table next to the arm: the hand would grow out of the arm's side
        const along = angle + Math.atan(edges.slope);
        const dx = fix.measured.x - (state.x + Math.sin(angle) * offset);
        const dy = fix.measured.y - (state.y - Math.cos(angle) * offset);
        const apart = Math.abs(Math.sin(along) * dx - Math.cos(along) * dy);
        const bent = Math.abs(angleDiff(fix.measured.angle, along));
        if (apart > (MAX_ASIDE + MAX_ASIDE_BENT * bent) * halfWidth * state.pxPerMeter) return null;
      }
      return { edges: { ...edges, offset }, angle };
    };
    const straight = look(0, 0, this.taper, MIN_EDGE_QUALITY);
    // without the hand, the pose comes from an earlier view of the arm, and its direction is known
    if (!fix) return straight;
    // a wrist taken to be bent may as well be straight, with the arm mistaken for pointing elsewhere
    const unbent = angleDiff(fix.measured.angle, state.angle);
    if (Math.abs(unbent) > BENDING && Math.abs(unbent) < MAX_UNBEND) {
      for (const share of [1, 0.6]) {
        const other = look(unbent * share, 0, this.taper, MIN_EDGE_QUALITY);
        if (other && other.edges.halfWidth !== null && other.edges.quality > STRAIGHTER * (straight?.edges.halfWidth ? straight.edges.quality : 0)) return other;
      }
    }
    if (straight && straight.edges.halfWidth !== null) return straight;
    let best: typeof straight = null;
    const consider = (found: typeof straight) => {
      if (found && found.edges.halfWidth !== null && (!best || found.edges.quality > best.edges.quality)) best = found;
    };
    for (const taper of TAPERS) consider(look(0, 0, taper, MIN_EDGE_QUALITY));
    if (best) return best;
    for (const slip of SLIPS) for (const taper of TAPERS) consider(look(0, slip, taper, MIN_EDGE_QUALITY));
    if (best) return best;
    const minQuality = this.measured < UNMEASURED ? MIN_FRESH_QUALITY : MIN_BENT_QUALITY;
    for (const bend of BENDS) for (const taper of TAPERS) consider(look(bend, 0, taper, minQuality));
    return best ?? straight;
  }

  private updateOpacity(frameTime: number) {
    // when the device gets stuck, nothing was seen in the meantime: that is no reason to fade
    const dt = Math.min(frameTime, MAX_FIX_S);
    if (this.lastGood === this.lastTime) this.unseen = 0;
    else this.unseen += dt * 1000;
    const show = this.state !== null && this.unseen < (this.atEdge ? HOLD_AT_EDGE_MS : this.turned ? HOLD_TURNED_MS : this.armInView ? HOLD_ARM_MS : HOLD_MS);
    if (!show && this.opacity === 1) this.hiddenAt = this.lastTime;
    const fadeIn = this.lastTime - this.hiddenAt < BLINK_MS ? FADE_BACK_MS : FADE_IN_MS;
    const fadeOut = this.turned ? FADE_TURNED_MS : FADE_OUT_MS;
    this.opacity = clamp(this.opacity + dt * 1000 * (show ? 1 / fadeIn : -1 / fadeOut), 0, 1);
    if (!show && this.opacity === 0) this.release();
  }
}

/** seconds between two frames, within reason; a 30 fps frame when there is no earlier one */
const elapsed = (from: number, to: number) => (from ? clamp((to - from) / 1000, 0.001, 0.25) : 1 / 30);

/** a blend factor quoted for 30 fps, converted to the real frame time */
const perFrame = (k: number, dt: number) => 1 - Math.pow(1 - Math.min(k, 0.999), dt * 30);
