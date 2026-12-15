import { clamp } from '@/lib/math/scalar';
import type { Vec3 } from '@/lib/math/vec3';
import type { FrameSampler } from './frame-sampler';

/** where the key light stands when the arm says nothing: above, in front, a little to the left */
const DEFAULT_LIGHT: Vec3 = [-0.4, 0.8, 1];
/** how far the light moves to the side when one side of the arm is black */
const SIDE_REACH = 2.5;

/** The forearm in the image, frame pixels. */
export interface ArmArea {
  x: number;
  y: number;
  /** direction toward the fingers, radians */
  angle: number;
  halfWidth: number;
  /** how much of it to look at, from the wrist toward the elbow */
  reach: number;
}

/**
 * Scene lighting estimate. The average brightness and tint of the frame drive the 3D lights and
 * reflections, so the watch dims in a dark room and warms under warm light. The arm itself shows
 * where the light comes from: being round, it is brighter on the side that faces the light.
 */
export class LightEstimator {
  /** smoothed scene luminance, 0..1 */
  luminance = 0.45;
  /** normalised tint (max channel = 1) */
  tint: Vec3 = [1, 1, 1];

  /** brightness difference between the arm's sides, as an image-plane vector; raw frame axes */
  private slant: [number, number] = [0, 0];

  update(pixels: FrameSampler, arm: ArmArea | null) {
    const [r, g, b] = pixels.meanColor().map((v) => v / 255);
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    this.luminance += (lum - this.luminance) * 0.2;
    const m = Math.max(r, g, b, 1e-3);
    this.tint = [r / m, g / m, b / m];
    if (arm) this.updateSlant(pixels, arm);
  }

  private updateSlant(pixels: FrameSampler, { x, y, angle, halfWidth, reach }: ArmArea) {
    const nx = -Math.sin(angle);
    const ny = Math.cos(angle);
    const brightness = [0, 0];
    for (const [i, side] of [-0.6, 0.6].entries()) {
      for (let k = 0; k < 8; k++) {
        const along = (reach * k) / 7;
        const at = pixels.offset(
          (x - Math.cos(angle) * along + nx * side * halfWidth) * pixels.scale,
          (y - Math.sin(angle) * along + ny * side * halfWidth) * pixels.scale,
        );
        if (at < 0) continue;
        brightness[i] += pixels.rgba[at] + pixels.rgba[at + 1] + pixels.rgba[at + 2];
      }
    }
    const total = brightness[0] + brightness[1];
    if (!total) return;
    const difference = (brightness[1] - brightness[0]) / total;
    this.slant[0] += (nx * difference - this.slant[0]) * 0.1;
    this.slant[1] += (ny * difference - this.slant[1]) * 0.1;
  }

  /** where the key light stands, in display axes (x right, y up, z toward the viewer) */
  direction(mirror: boolean): Vec3 {
    const [x, y, z] = DEFAULT_LIGHT;
    return [x + (mirror ? -1 : 1) * this.slant[0] * SIDE_REACH, y - this.slant[1] * SIDE_REACH, z];
  }

  /** light multiplier derived from the scene brightness */
  get intensity() {
    return clamp(this.luminance / 0.5, 0.45, 1.1);
  }
}
