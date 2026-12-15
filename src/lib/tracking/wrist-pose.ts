import { add, cross, dot, mean4, mul, norm, sub, type Vec3 } from '@/lib/math/vec3';
import { fitPalm, PALM, palmNormal, toVec3 } from './palm-fit';
import type { Point3, TrackedHand } from './types';

/**
 * The wrist in raw frame space: x right, y down, in pixels of the un-mirrored frame.
 * Angles are in radians.
 */
export interface WristState {
  /** centre line of the arm at the wrist */
  x: number;
  y: number;
  /** direction of the forearm toward the fingers, in the image plane */
  angle: number;
  /** frame pixels per metre at the wrist */
  pxPerMeter: number;
  /** rotation about the forearm: 0 = back of the wrist faces the camera */
  turn: number;
  /** depth component of the forearm direction (+ away from the camera) */
  pitch: number;
}

/** What the landmarks of one frame say about the wrist. */
export interface HandMeasurement extends WristState {
  /** 0..1: how much of the palm is inside the frame; outside it the landmarks are guesses */
  trust: number;
}

/**
 * The plane through the wrist, index and little-finger knuckles is not parallel to the wrist: a
 * hand held square to the camera measures 12–15° turned toward the little finger, on both hands
 * and both sides.
 */
export const PALM_TURN_BIAS = (12 * Math.PI) / 180;

export function measureHand({ lm, wlm, realRight }: TrackedHand, W: number, H: number, flipSide: boolean): HandMeasurement {
  const P = (i: number): Vec3 => [lm[i].x * W, lm[i].y * H, 0];
  const Q = (i: number) => toVec3(wlm[i]);

  const toKnuckles = sub(mean4(P(5), P(9), P(13), P(17)), P(0));
  const palm = sub(mean4(Q(5), Q(9), Q(13), Q(17)), Q(0));

  const dorsal = mul(palmNormal(wlm), realRight ? -1 : 1);
  const angle = Math.atan2(toKnuckles[1], toKnuckles[0]);
  // MediaPipe's depth is noisy and a try-on arm is roughly parallel to the screen: keep a little.
  const pitch = 0.25 * norm(palm)[2];
  const { side } = turnBasis(angle, pitch);
  const bias = realRight ? PALM_TURN_BIAS : -PALM_TURN_BIAS;
  const { pxPerMeter, width } = fitPalm(lm, W, H);
  // Which way the palm is turned only the 3D landmarks can tell; how far, its visible width says
  // better, above all near the side view, where their depth is at its worst.
  const turn = Math.atan2(dot(dorsal, side), realRight ? -width : width);

  return {
    x: lm[0].x * W,
    y: lm[0].y * H,
    angle,
    pxPerMeter,
    turn: turn - bias + (flipSide ? Math.PI : 0),
    pitch,
    trust: PALM.filter((i) => inFrame(lm[i])).length / PALM.length,
  };
}

const inFrame = (p: Point3) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1;

/** Forearm axis and the two directions `turn` is measured between, in raw space (z away from the camera). */
function turnBasis(angle: number, pitch: number) {
  const arm = norm([Math.cos(angle), Math.sin(angle), pitch]);
  const toCamera: Vec3 = [0, 0, -1];
  const front = norm(sub(toCamera, mul(arm, dot(toCamera, arm))));
  return { arm, front, side: cross(arm, front) };
}

/** Wrist axes in display (three.js) space: x right, y up, z toward the viewer. */
export function wristAxes({ angle, turn, pitch }: WristState, mirror: boolean) {
  const { arm, front, side } = turnBasis(angle, pitch);
  const dorsal = add(mul(front, Math.cos(turn)), mul(side, Math.sin(turn)));
  const toDisplay = (v: Vec3): Vec3 => [mirror ? -v[0] : v[0], -v[1], -v[2]];
  const axisArm = toDisplay(arm);
  const axisDorsal = toDisplay(dorsal);
  return { axisArm, axisDorsal, axisLat: cross(axisArm, axisDorsal) };
}
