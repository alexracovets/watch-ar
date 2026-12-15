import { mean } from '@/lib/math/scalar';
import type { Point3 } from './types';

/** Landmarks of the palm: wrist and the four knuckles. They move as one rigid, nearly flat piece. */
export const PALM = [0, 5, 9, 13, 17];

/**
 * An average palm laid flat, in metres: along the hand, and across it toward the thumb. Measured
 * with MediaPipe on photos of hands held square to the camera, where it is most accurate.
 */
const TEMPLATE = [[0, 0], [0.0978, 0.0337], [0.1, 0.01], [0.0953, -0.0109], [0.0787, -0.0305]];

const centred = (() => {
  const u = mean(TEMPLATE.map((p) => p[0]));
  const v = mean(TEMPLATE.map((p) => p[1]));
  return TEMPLATE.map(([pu, pv]) => [pu - u, pv - v]);
})();
const UU = centred.reduce((a, [u]) => a + u * u, 0);
const UV = centred.reduce((a, [u, v]) => a + u * v, 0);
const VV = centred.reduce((a, [, v]) => a + v * v, 0);
const DET = UU * VV - UV * UV;

/** wrist → middle of the knuckles on the template, metres: the unit for "along the arm" */
export const HAND_LENGTH = mean(TEMPLATE.slice(1).map(([u]) => u));

/**
 * Pixels per metre at the palm, from landmarks in pixels. MediaPipe's metric landmarks change size
 * with the viewing angle (by a factor of two when the hand is seen from the side), the palm does not.
 * Turning a flat shape only ever shortens it, and never along its turning axis, so the longest
 * stretch of the template → image map is the true scale, whatever the angle.
 */
export function palmScale(lm: Point3[]) {
  const pts = PALM.map((i) => [lm[i].x, lm[i].y]);
  const mx = mean(pts.map((p) => p[0]));
  const my = mean(pts.map((p) => p[1]));
  let xu = 0, xv = 0, yu = 0, yv = 0;
  centred.forEach(([u, v], i) => {
    const x = pts[i][0] - mx;
    const y = pts[i][1] - my;
    xu += x * u; xv += x * v; yu += y * u; yv += y * v;
  });
  // least-squares image vectors of one metre along and one metre across the palm
  const ax = (xu * VV - xv * UV) / DET, ay = (yu * VV - yv * UV) / DET;
  const cx = (xv * UU - xu * UV) / DET, cy = (yv * UU - yu * UV) / DET;
  const E = ax * ax + ay * ay;
  const G = cx * cx + cy * cy;
  const F = ax * cx + ay * cy;
  return Math.sqrt((E + G) / 2 + Math.hypot((E - G) / 2, F)) || 1;
}
