import { add, cross, dot, len, mean4, mul, norm, sub, type Vec3 } from '@/lib/math/vec3';
import type { Point3 } from './types';

export interface WristPose {
  /** display-space point `along` hand lengths from the wrist toward the elbow */
  pos: (along: number, wristThicknessPx?: number) => Vec3;
  /** unit vectors in display space */
  axisArm: Vec3;
  axisDorsal: Vec3;
  axisLat: Vec3;
  pxPerMeter: number;
  handLenPx: number;
  /** raw image-space landmark i in pixels */
  P: (i: number) => Vec3;
  /** raw pixels → display space */
  pToDisp: (p: Vec3) => Vec3;
  /** raw-pixel point on the forearm centre line */
  forearmPx: (along: number) => Vec3;
}

interface SolveInput {
  lm: Point3[];
  wlm: Point3[];
  realRight: boolean;
}

const DEG = Math.PI / 180;

/**
 * Solve the wrist pose.
 * Raw space: x right, y down, z away from camera (MediaPipe convention), in pixels.
 * Display (three.js) space: origin at image centre, x right, y up, z toward the viewer.
 */
export function solveWristPose(
  { lm, wlm, realRight }: SolveInput,
  W: number,
  H: number,
  mirror: boolean,
  flipSide: boolean,
): WristPose {
  const P = (i: number): Vec3 => [lm[i].x * W, lm[i].y * H, lm[i].z * W];
  const Q = (i: number): Vec3 => [wlm[i].x, wlm[i].y, wlm[i].z];

  // Scale: image-space (pixel) bone lengths against metric world lengths.
  const pairs = [[0, 5], [0, 17], [5, 17], [0, 9], [0, 13], [5, 9], [9, 13], [13, 17]];
  let pxSum = 0;
  let mSum = 0;
  for (const [a, b] of pairs) {
    pxSum += len(sub(P(a), P(b)));
    mSum += len(sub(Q(a), Q(b)));
  }
  const pxPerMeter = pxSum / Math.max(mSum, 1e-6);

  // Orientation from metric world landmarks (better depth than image z).
  const mcp = mean4(Q(5), Q(9), Q(13), Q(17));
  // The forearm is held roughly parallel to the screen during a try-on, so take its direction
  // from the image and keep only a little of MediaPipe's noisy depth.
  const mcpImg = mean4(P(5), P(9), P(13), P(17));
  const d2 = sub(mcpImg, P(0));
  const l2 = Math.hypot(d2[0], d2[1]) || 1;
  const hand3 = norm(sub(mcp, Q(0)));
  const toFingers = norm([d2[0] / l2, d2[1] / l2, 0.25 * hand3[2]]);

  // For a real right hand in raw image coords this cross product points out of the palm.
  let palmN = norm(cross(sub(Q(5), Q(0)), sub(Q(17), Q(0))));
  if (!realRight) palmN = mul(palmN, -1);
  if (flipSide) palmN = mul(palmN, -1);
  let dorsal = mul(palmN, -1);
  dorsal = norm(sub(dorsal, mul(toFingers, dot(dorsal, toFingers))));

  // MediaPipe reads a straight-on wrist as turned by 10–15°, which pushes the watch face
  // off-centre. Compress small turn angles toward 0; real turns pass through unchanged.
  {
    const z0 = norm(sub([0, 0, -1], mul(toFingers, dot([0, 0, -1], toFingers))));
    const x0 = cross(toFingers, z0);
    const phi = Math.atan2(dot(dorsal, x0), dot(dorsal, z0));
    const phi2 = phi * Math.min(1, Math.abs(phi) / (35 * DEG));
    dorsal = add(mul(z0, Math.cos(phi2)), mul(x0, Math.sin(phi2)));
  }

  // Raw → display: diag(m, -1, -1), m = -1 when mirrored.
  const m = mirror ? -1 : 1;
  const toDisp = (v: Vec3): Vec3 => [v[0] * m, -v[1], -v[2]];
  const pToDisp = (p: Vec3): Vec3 => [mirror ? W / 2 - p[0] : p[0] - W / 2, H / 2 - p[1], -p[2]];

  const axisArm = toDisp(toFingers);
  const axisDorsal = toDisp(dorsal);
  const axisLat = cross(axisArm, axisDorsal);

  const wristPx = P(0);
  const mcpPx = mean4(P(5), P(9), P(13), P(17));
  const handLenPx = len(sub(mcpPx, wristPx));
  const towardElbow = norm(sub(wristPx, mcpPx));

  const forearmPx = (along: number) => add(wristPx, mul(towardElbow, along * handLenPx));
  // Landmark 0 sits near the palm surface: a small nudge along the dorsal axis keeps the
  // visible surface aligned with the skin edge.
  const pos = (along: number, wristThicknessPx = 0) =>
    add(pToDisp(forearmPx(along)), mul(axisDorsal, -0.12 * wristThicknessPx));

  return { pos, axisArm, axisDorsal, axisLat, pxPerMeter, handLenPx, P, pToDisp, forearmPx };
}
