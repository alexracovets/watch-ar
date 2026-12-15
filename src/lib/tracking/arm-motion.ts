import { apply, IDENTITY, type Similarity } from '@/lib/math/similarity';
import type { FrameSampler, GrayLevel } from '@/lib/vision/frame-sampler';
import { Patch, warpPoint, warpZoom, type Warp } from '@/lib/vision/patch-tracker';
import { HAND_LENGTH } from './palm-fit';
import type { WristState } from './wrist-pose';

/** correlation above which a patch counts as found again: since the last frame, since the keyframe */
const FOLLOW_OK = 0.6;
const ANCHOR_OK = 0.75;
/** the arm cannot get nearer or farther by more than this between two frames */
const MAX_ZOOM = 1.33;
const KEYFRAME_MS = 400;
/** a keyframe seen from this much nearer or farther is too coarse to compare with */
const RENEW_ZOOM = 1.3;
/** RGB distance between the followed arm and the keyframe's arm that means "not the arm any more" */
const MAX_COLOR_SHIFT = 45;

interface Keyframe {
  patch: Patch;
  state: WristState;
  color: number[];
  time: number;
}

/**
 * Follows the pixels of the forearm: from frame to frame, and back to a keyframe (the last trusted
 * view of the arm), which cancels the drift that frame-to-frame motion builds up.
 */
export class ArmMotion {
  private keyframe: Keyframe | null = null;

  reset() {
    this.keyframe = null;
  }

  /**
   * The pose carried along with the arm from an earlier frame to this one; null if the arm was not
   * found again.
   */
  follow(earlier: GrayLevel[] | null, frame: FrameSampler, state: WristState, halfWidth: number): WristState | null {
    if (!earlier) return null;
    const { warp, score } = new Patch(earlier, armRegion(frame, state, halfWidth)).align(frame.gray);
    const zoom = warpZoom(warp);
    if (score < FOLLOW_OK || zoom < 1 / MAX_ZOOM || zoom > MAX_ZOOM) return null;
    return warped(state, warp, frame.scale);
  }

  /**
   * The pose according to the keyframe, and how alike the skin looks (−1..1); null if the arm was not
   * found again.
   */
  reanchor(frame: FrameSampler, state: WristState): { state: WristState; likeness: number } | null {
    const key = this.keyframe;
    if (!key) return null;
    const zoom = state.pxPerMeter / key.state.pxPerMeter;
    const rotation = state.angle - key.state.angle;
    const init: Warp = {
      ...key.patch.identity(),
      a: zoom * Math.cos(rotation),
      b: zoom * Math.sin(rotation),
      tx: (state.x - key.state.x) * frame.scale,
      ty: (state.y - key.state.y) * frame.scale,
    };
    const { warp, score } = key.patch.align(frame.gray, init, 1);
    if (score < ANCHOR_OK) return null;
    return {
      state: { ...warped(key.state, warp, frame.scale), turn: state.turn, pitch: state.pitch },
      likeness: key.patch.likeness(frame.gray, warp),
    };
  }

  /** Is there still an arm under the pose, going by its colour? */
  looksLikeArm(frame: FrameSampler, state: WristState) {
    const now = armColor(frame, state);
    const ref = this.keyframe?.color;
    return !!now && !!ref && Math.hypot(now[0] - ref[0], now[1] - ref[1], now[2] - ref[2]) < MAX_COLOR_SHIFT;
  }

  /**
   * Make this view the keyframe, if the current one is due for replacement.
   * @param handSeen the pose comes from the hand itself; otherwise from the keyframe, which then is
   * only replaced when the arm has come much nearer, and passes its colour on, or a slow slide onto
   * the background would go unnoticed
   */
  remember(frame: FrameSampler, state: WristState, halfWidth: number, time: number, handSeen: boolean) {
    const key = this.keyframe;
    if (key && time - key.time < KEYFRAME_MS) return;
    if (key && !handSeen && Math.abs(Math.log(state.pxPerMeter / key.state.pxPerMeter)) < Math.log(RENEW_ZOOM)) return;
    const color = key && !handSeen ? key.color : armColor(frame, state);
    if (!color) return;
    this.keyframe = {
      patch: new Patch(frame.gray, armRegion(frame, state, halfWidth)),
      state: { ...state },
      color,
      time,
    };
  }
}

/** The shift, rotation and zoom of the image, in frame pixels, that takes one pose to the other. */
export function motionBetween(from: WristState, to: WristState): Similarity {
  const zoom = to.pxPerMeter / from.pxPerMeter;
  const turn = to.angle - from.angle;
  const linear = { ...IDENTITY, a: zoom * Math.cos(turn), b: zoom * Math.sin(turn) };
  const [x, y] = apply(linear, from.x, from.y);
  return { ...linear, tx: to.x - x, ty: to.y - y };
}

/** the part of the image that is followed: the forearm and the back of the hand */
function armRegion({ scale }: FrameSampler, state: WristState, halfWidth: number) {
  const hand = HAND_LENGTH * state.pxPerMeter * scale;
  return {
    x: state.x * scale,
    y: state.y * scale,
    ux: Math.cos(state.angle),
    uy: Math.sin(state.angle),
    back: -hand,
    front: 0.6 * hand,
    halfWidth: 1.05 * halfWidth * state.pxPerMeter * scale,
  };
}

function warped(state: WristState, warp: Warp, scale: number): WristState {
  const [x, y] = warpPoint(warp, state.x * scale, state.y * scale);
  return {
    ...state,
    x: x / scale,
    y: y / scale,
    angle: state.angle + Math.atan2(warp.b, warp.a),
    pxPerMeter: state.pxPerMeter * warpZoom(warp),
  };
}

/** mean colour along the middle of the forearm, null when it is out of frame */
function armColor(frame: FrameSampler, state: WristState) {
  const sum = [0, 0, 0];
  let n = 0;
  const step = (HAND_LENGTH * state.pxPerMeter * frame.scale) / 12;
  for (let i = 0; i < 12; i++) {
    const k = frame.offset(
      state.x * frame.scale - Math.cos(state.angle) * step * i,
      state.y * frame.scale - Math.sin(state.angle) * step * i,
    );
    if (k < 0) continue;
    for (let c = 0; c < 3; c++) sum[c] += frame.rgba[k + c];
    n++;
  }
  return n ? sum.map((v) => v / n) : null;
}
