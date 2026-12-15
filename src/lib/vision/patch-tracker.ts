import { LEVELS, type GrayLevel } from './frame-sampler';

/** x' = c + t + [a −b; b a]·(x − c): a 2D shift, rotation and zoom about `c`, in low-res pixels. */
export interface Warp {
  cx: number;
  cy: number;
  a: number;
  b: number;
  tx: number;
  ty: number;
}

/** Oriented rectangle in low-res pixels; `ux, uy` points along the arm. */
export interface PatchRegion {
  x: number;
  y: number;
  ux: number;
  uy: number;
  /** extent along the axis, from `back` (negative) to `front` */
  back: number;
  front: number;
  halfWidth: number;
}

const ALONG = 32;
const ACROSS = 20;
const SAMPLES = ALONG * ACROSS;
const ITERATIONS = 10;
/** residual (grey levels) at which a pixel counts half: occlusions and background drop out */
const ROBUST = 14;
const MIN_SAMPLES = 120;
/** the correlation when less than that is in the frame */
const UNSEEN = -1;
/** share of the width that is safely within the arm's outline */
const INSIDE = 0.7;

/** scratch space of `refine`: where each sample lands in the image, and how far off it is */
const atX = new Float64Array(SAMPLES);
const atY = new Float64Array(SAMPLES);
const diff = new Float32Array(SAMPLES);

function bilinear(img: GrayLevel, x: number, y: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 + 1 >= img.w || y0 + 1 >= img.h) return NaN;
  const fx = x - x0;
  const fy = y - y0;
  const i = y0 * img.w + x0;
  const d = img.data;
  return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + img.w] * (1 - fx) + d[i + img.w + 1] * fx) * fy;
}

/** Level l averages 2^l pixels, so its sample centres sit half a block in. */
const toLevel = (v: number, l: number) => (v + 0.5) / (1 << l) - 0.5;

/** A patch of one frame that can be found again in later frames. */
export class Patch {
  private readonly px = new Float32Array(SAMPLES);
  private readonly py = new Float32Array(SAMPLES);
  private readonly values: Float32Array[];
  private readonly size: number;

  constructor(pyramid: GrayLevel[], private readonly region: PatchRegion) {
    const { x, y, ux, uy, back, front, halfWidth } = region;
    this.size = Math.max(halfWidth, (front - back) / 2, 1);
    for (let j = 0, k = 0; j < ALONG; j++) {
      const s = back + ((front - back) * (j + 0.5)) / ALONG;
      for (let i = 0; i < ACROSS; i++, k++) {
        const t = halfWidth * ((2 * (i + 0.5)) / ACROSS - 1);
        this.px[k] = s * ux - t * uy;
        this.py[k] = s * uy + t * ux;
      }
    }
    this.values = pyramid.map((img, l) =>
      this.px.map((dx, k) => bilinear(img, toLevel(x + dx, l), toLevel(y + this.py[k], l))),
    );
  }

  identity(): Warp {
    return { cx: this.region.x, cy: this.region.y, a: 1, b: 0, tx: 0, ty: 0 };
  }

  /**
   * Coarse-to-fine direct alignment (robust Gauss-Newton on brightness).
   * `score` is the normalised correlation of the aligned patch, −1..1.
   */
  align(pyramid: GrayLevel[], init = this.identity(), fromLevel = LEVELS - 1): { warp: Warp; score: number } {
    const w = { ...init };
    for (let l = fromLevel; l >= 0; l--) {
      for (let it = 0; it < ITERATIONS; it++) {
        const step = this.refine(pyramid[l], l, w);
        if (step === null) return { warp: w, score: -1 };
        if (step < 0.02) break;
      }
    }
    return { warp: w, score: this.correlation(pyramid[1], 1, w) };
  }

  /**
   * How alike the inside of the patch is after alignment, −1..1. The full score is mostly outline, and
   * an arm keeps its outline when it turns; its inside does not stay the same. Looks at a coarse level,
   * where camera noise has averaged out, and only behind the centre: in front of it is the hand, which
   * also looks different when it merely bends. Close up, when too little of the arm is in the frame,
   * the hand has to do.
   */
  likeness(pyramid: GrayLevel[], warp: Warp) {
    const arm = this.correlation(pyramid[2], 2, warp, INSIDE, true);
    return arm === UNSEEN ? this.correlation(pyramid[2], 2, warp, INSIDE) : arm;
  }

  /** One Gauss-Newton step; returns how far the patch moved (low-res px), or null if it is off-frame. */
  private refine(img: GrayLevel, l: number, w: Warp) {
    const T = this.values[l];
    const { w: iw, h: ih, data } = img;
    const k = 1 / (1 << l);
    let mean = 0;
    let count = 0;
    for (let i = 0; i < SAMPLES; i++) {
      atX[i] = toLevel(warpX(w, this.px[i], this.py[i]), l);
      atY[i] = toLevel(warpY(w, this.px[i], this.py[i]), l);
      diff[i] = bilinear(img, atX[i], atY[i]) - T[i];
      if (!Number.isNaN(diff[i])) {
        mean += diff[i];
        count++;
      }
    }
    if (count < MIN_SAMPLES) return null;
    mean /= count; // exposure change between the frames

    // unknowns: a, b (scaled by the patch size, for conditioning), tx, ty
    const { size } = this;
    const H = new Float64Array(16);
    const g = new Float64Array(4);
    const J = [0, 0, 0, 0];
    for (let i = 0; i < SAMPLES; i++) {
      if (Number.isNaN(diff[i])) continue;
      const x0 = Math.floor(atX[i]);
      const y0 = Math.floor(atY[i]);
      if (x0 < 1 || y0 < 1 || x0 + 2 >= iw || y0 + 2 >= ih) continue;
      // central differences of the bilinear image: the four lookups share their weights
      const fx = atX[i] - x0;
      const fy = atY[i] - y0;
      const o = y0 * iw + x0;
      const n = o + iw;
      const gx = 0.5 * k * (
        ((data[o + 1] - data[o - 1]) * (1 - fx) + (data[o + 2] - data[o]) * fx) * (1 - fy) +
        ((data[n + 1] - data[n - 1]) * (1 - fx) + (data[n + 2] - data[n]) * fx) * fy
      );
      const gy = 0.5 * k * (
        ((data[n] - data[o - iw]) * (1 - fx) + (data[n + 1] - data[o - iw + 1]) * fx) * (1 - fy) +
        ((data[n + iw] - data[o]) * (1 - fx) + (data[n + iw + 1] - data[o + 1]) * fx) * fy
      );
      const x = this.px[i];
      const y = this.py[i];
      const e = diff[i] - mean;
      const r = e / ROBUST;
      const weight = 1 / (1 + r * r);
      J[0] = (gx * x + gy * y) / size;
      J[1] = (gy * x - gx * y) / size;
      J[2] = gx;
      J[3] = gy;
      for (let p = 0; p < 4; p++) {
        g[p] -= weight * J[p] * e;
        for (let q = 0; q < 4; q++) H[p * 4 + q] += weight * J[p] * J[q];
      }
    }
    // damping keeps directions without texture (e.g. along a smooth arm) where they were
    for (let p = 0; p < 4; p++) H[p * 5] += 1 + 0.002 * (H[0] + H[5] + H[10] + H[15]);
    const d = solve4(H, g);
    w.a += d[0] / size;
    w.b += d[1] / size;
    w.tx += d[2];
    w.ty += d[3];
    return Math.abs(d[0]) + Math.abs(d[1]) + Math.abs(d[2]) + Math.abs(d[3]);
  }

  /** @param inside only the middle columns, this share of them; @param behind only the rows behind the centre */
  private correlation(img: GrayLevel, l: number, w: Warp, inside = 1, behind = false) {
    const T = this.values[l];
    let n = 0, si = 0, st = 0, sii = 0, stt = 0, sit = 0;
    const skip = Math.round((ACROSS * (1 - inside)) / 2);
    const { back, front } = this.region;
    const end = behind ? Math.round((ALONG * -back) / (front - back)) * ACROSS : SAMPLES;
    for (let i = 0; i < end; i++) {
      const column = i % ACROSS;
      if (column < skip || column >= ACROSS - skip) continue;
      const v = bilinear(img, toLevel(warpX(w, this.px[i], this.py[i]), l), toLevel(warpY(w, this.px[i], this.py[i]), l));
      const t = T[i];
      if (Number.isNaN(v) || Number.isNaN(t)) continue;
      n++;
      si += v; st += t; sii += v * v; stt += t * t; sit += v * t;
    }
    if (n < MIN_SAMPLES) return UNSEEN;
    const vi = sii - (si * si) / n;
    const vt = stt - (st * st) / n;
    if (vi < n || vt < n) return 0; // no texture at all: the match means nothing
    return (sit - (si * st) / n) / Math.sqrt(vi * vt);
  }
}

/** image position of the point at (dx, dy) from the patch centre */
const warpX = (w: Warp, dx: number, dy: number) => w.cx + w.tx + w.a * dx - w.b * dy;
const warpY = (w: Warp, dx: number, dy: number) => w.cy + w.ty + w.b * dx + w.a * dy;

export const warpPoint = (w: Warp, x: number, y: number): [number, number] => [
  warpX(w, x - w.cx, y - w.cy),
  warpY(w, x - w.cx, y - w.cy),
];

export const warpZoom = (w: Warp) => Math.hypot(w.a, w.b);

/** Gaussian elimination on a damped (positive-definite) 4×4 system. */
function solve4(H: Float64Array, g: Float64Array) {
  for (let c = 0; c < 4; c++) {
    for (let r = c + 1; r < 4; r++) {
      const f = H[r * 4 + c] / H[c * 5];
      for (let k = c; k < 4; k++) H[r * 4 + k] -= f * H[c * 4 + k];
      g[r] -= f * g[c];
    }
  }
  for (let r = 3; r >= 0; r--) {
    for (let k = r + 1; k < 4; k++) g[r] -= H[r * 4 + k] * g[k];
    g[r] /= H[r * 5];
  }
  return g;
}
