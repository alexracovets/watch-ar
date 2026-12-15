import { add, cross, dot, mul, norm, sub, type Vec3 } from '@/lib/math/vec3';
import { PALM } from './palm-fit';
import type { Point3, TrackedHand } from './types';
import { readWrist } from './wrist-net';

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
  /** slope of the forearm into the picture (+ fingers away from the camera) */
  pitch: number;
}

/** What the landmarks of one frame say about the wrist. */
export interface HandMeasurement extends WristState {
  /** 0..1: how much of the palm is inside the frame; outside it the landmarks are guesses */
  trust: number;
}

export function measureHand({ lm, wlm, realRight }: TrackedHand, W: number, H: number, flipSide: boolean): HandMeasurement {
  const pixels = lm.map((p) => ({ x: p.x * W, y: p.y * H, z: p.z * W }));
  const { x, y, arm, dorsal, pxPerMeter } = readWrist(pixels, wlm, realRight);
  const [ax, ay, pitch] = norm(arm);
  const angle = Math.atan2(ay, ax);
  const { front, side } = turnBasis(angle, pitch / Math.hypot(ax, ay));
  return {
    x,
    y,
    angle,
    pxPerMeter,
    turn: Math.atan2(dot(dorsal, side), dot(dorsal, front)) + (flipSide ? Math.PI : 0),
    pitch: pitch / Math.hypot(ax, ay),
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
