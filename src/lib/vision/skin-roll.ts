import { bilinear, type FrameSampler } from './frame-sampler';

/** Where the forearm is in the image: frame pixels, `angle` toward the fingers. */
export interface ArmView {
  x: number;
  y: number;
  angle: number;
  /** half of how wide the arm looks, and half of how wide it is from the back */
  halfWidth: number;
  fullHalfWidth: number;
}

const ROWS = 36;
const COLUMNS = 48;
/** the strip reaches this many visible half-widths to either side… */
const REACH = 1.25;
/** …and from here to there behind the wrist, in full half-widths */
const FROM = 0.3;
const TO = 3.3;
/** rows over which the mean brightness is taken away: shading runs along the arm, skin marks do not */
const SHADING = 6;
/** only the middle of the arm is compared: toward the outline the skin is seen too much from the side */
const INSIDE = 0.8;
const PROBES = 19;
const MIN_PROBES = 150;
/** a skin mark turned this far from the middle (radians) is hardly visible any more */
const HORIZON = 1.15;
/** how far the strip may have slid along the arm, rows */
const SLIDES = [-2, -1, 0, 1, 2];
/** the search: how far the rotation may be from the expected one, and in what steps; radians */
const RANGE = 0.42;
const STEP = 0.07;
/** correlation from which the rotation counts as seen, and from which it is certain */
const SEEN = 0.5;
const CERTAIN = 0.75;
/** compare with the same earlier view until the arm has turned this far, or that many frames passed */
const MAX_ROLL = 0.35;
const MAX_AGE = 3;

/** column → angle around the arm, and the probes to either side of the middle */
const PROBE_ANGLES = Array.from({ length: PROBES }, (_, i) => Math.asin(INSIDE * ((2 * i) / (PROBES - 1) - 1)));
const column = (sine: number) => ((sine / REACH + 1) * COLUMNS) / 2 - 0.5;
const PROBE_COLUMNS = PROBE_ANGLES.map((angle) => column(Math.sin(angle)));

/**
 * Sees the forearm turn about its own axis by its skin: hairs, veins and spots travel across the arm
 * while its outline stays. Unlike the hand landmarks this has no lag and works without the hand, but
 * it only tells how much the arm has turned, not how it is turned.
 */
export class SkinRoll {
  private key: Float32Array | null = null;
  /** how far the arm had turned in the latest frame since the key one */
  private since = 0;
  private age = 0;
  private found: number | null = null;

  reset() {
    this.key = null;
  }

  /**
   * Rotation around the arm since the last `remember`, in radians of a round arm, with how certain it
   * is (0..1); null when the skin shows nothing.
   * @param expected the rotation to look around
   */
  measure(frame: FrameSampler, view: ArmView, expected: number): { roll: number; certainty: number } | null {
    this.found = null;
    const { key } = this;
    if (!key) return null;
    const now = read(frame, view);
    const centre = this.since + expected;
    const tried = new Map<number, number>();
    const score = (step: number) => {
      const known = tried.get(step);
      if (known !== undefined) return known;
      const value = likeness(key, now, centre + step * STEP);
      tried.set(step, value);
      return value;
    };
    const last = Math.round(RANGE / STEP);
    let best = 0;
    for (let step = -last; step <= last; step++) if (score(step) > score(best)) best = step;
    if (Math.abs(best) === last || score(best) < SEEN) return null;
    // the top of a parabola through the best step and its neighbours
    const [before, top, after] = [score(best - 1), score(best), score(best + 1)];
    const bow = before - 2 * top + after;
    const total = centre + (best + (bow < 0 ? (0.5 * (before - after)) / bow : 0)) * STEP;
    this.found = total;
    return { roll: total - this.since, certainty: Math.min(1, (top - SEEN) / (CERTAIN - SEEN)) };
  }

  /** The arm's final place in this frame, for the next one to be compared with. */
  remember(frame: FrameSampler, view: ArmView) {
    if (this.key && this.found !== null && ++this.age < MAX_AGE && Math.abs(this.found) < MAX_ROLL) {
      this.since = this.found;
      return;
    }
    this.key = read(frame, view);
    this.since = this.age = 0;
  }
}

/** The forearm laid out straight: rows along it, columns across, without its shading. */
function read(frame: FrameSampler, view: ArmView) {
  const { scale } = frame;
  const image = frame.gray[0];
  const ux = Math.cos(view.angle);
  const uy = Math.sin(view.angle);
  const raw = new Float32Array(ROWS * COLUMNS);
  for (let r = 0, k = 0; r < ROWS; r++) {
    const back = (FROM + ((TO - FROM) * (r + 0.5)) / ROWS) * view.fullHalfWidth;
    for (let c = 0; c < COLUMNS; c++, k++) {
      const aside = REACH * ((2 * (c + 0.5)) / COLUMNS - 1) * view.halfWidth;
      raw[k] = bilinear(image, (view.x - ux * back - uy * aside) * scale, (view.y - uy * back + ux * aside) * scale);
    }
  }
  const skin = new Float32Array(ROWS * COLUMNS);
  for (let c = 0; c < COLUMNS; c++) {
    for (let r = 0; r < ROWS; r++) {
      let sum = 0;
      let n = 0;
      for (let q = Math.max(0, r - SHADING); q <= Math.min(ROWS - 1, r + SHADING); q++) {
        const v = raw[q * COLUMNS + c];
        if (Number.isNaN(v)) continue;
        sum += v;
        n++;
      }
      skin[r * COLUMNS + c] = raw[r * COLUMNS + c] - sum / n;
    }
  }
  return skin;
}

/** Correlation of the two skins, one turned by `roll`, at the best slide along the arm. */
function likeness(from: Float32Array, to: Float32Array, roll: number) {
  let best = -1;
  for (const slide of SLIDES) {
    let n = 0, si = 0, sj = 0, sii = 0, sjj = 0, sij = 0;
    for (let p = 0; p < PROBES; p++) {
      const angle = PROBE_ANGLES[p] + roll;
      if (Math.abs(angle) > HORIZON) continue;
      const a = PROBE_COLUMNS[p];
      const b = column(Math.sin(angle));
      const a0 = Math.floor(a);
      const b0 = Math.floor(b);
      const fa = a - a0;
      const fb = b - b0;
      for (let r = 2; r < ROWS - 2; r++) {
        const i = from[r * COLUMNS + a0] * (1 - fa) + from[r * COLUMNS + a0 + 1] * fa;
        const j = to[(r + slide) * COLUMNS + b0] * (1 - fb) + to[(r + slide) * COLUMNS + b0 + 1] * fb;
        if (Number.isNaN(i + j)) continue;
        n++;
        si += i; sj += j; sii += i * i; sjj += j * j; sij += i * j;
      }
    }
    if (n < MIN_PROBES) continue;
    const spread = (sii - (si * si) / n) * (sjj - (sj * sj) / n);
    if (spread > 0) best = Math.max(best, (sij - (si * sj) / n) / Math.sqrt(spread));
  }
  return best;
}
