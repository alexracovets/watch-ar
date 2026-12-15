import { OneEuro } from './one-euro';
import type { Point3 } from './types';

/** One-Euro filter on every coordinate of the image and world landmarks. */
export class LandmarkSmoother {
  private img: OneEuro[];
  private world: OneEuro[];

  constructor(n = 21) {
    this.img = Array.from({ length: n * 3 }, () => new OneEuro());
    this.world = Array.from({ length: n * 3 }, () => new OneEuro());
  }

  /** smooth 0..1 → min cutoff 4 Hz .. 0.25 Hz; responsiveness 0..1 → beta */
  configure(smooth: number, responsiveness: number) {
    const minCutoff = 4 * Math.pow(0.0625, smooth);
    const beta = 0.002 + responsiveness * responsiveness * 0.6;
    for (const f of this.img) { f.minCutoff = minCutoff; f.beta = beta * 10; }
    for (const f of this.world) { f.minCutoff = minCutoff; f.beta = beta * 40; }
  }

  reset() {
    this.img.forEach((f) => f.reset());
    this.world.forEach((f) => f.reset());
  }

  apply(lm: Point3[], wlm: Point3[], t: number) {
    const run = (filters: OneEuro[], pts: Point3[]) =>
      pts.map((p, i) => ({
        x: filters[i * 3].filter(p.x, t),
        y: filters[i * 3 + 1].filter(p.y, t),
        z: filters[i * 3 + 2].filter(p.z, t),
      }));
    return { lm: run(this.img, lm), wlm: run(this.world, wlm) };
  }
}
