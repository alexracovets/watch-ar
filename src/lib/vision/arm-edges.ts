import { clamp, mean, median } from '@/lib/math/scalar';
import type { FrameSampler } from './frame-sampler';

export interface ArmEdgeInput {
  /** wrist centre and unit direction toward the elbow, raw frame pixels */
  x: number;
  y: number;
  ex: number;
  ey: number;
  /** expected half-width of the arm at the wrist, frame pixels */
  halfWidth: number;
  /** expected growth of the half-width per pixel toward the elbow: large when the elbow is nearer the camera */
  taper: number;
  /** how far toward the elbow to look, frame pixels */
  reach: number;
  /** how far the real width may be from the expected one: wide at first, tight once it is known */
  tolerance: number;
}

export interface ArmEdges {
  /** sideways shift of the arm's centre line at the wrist, frame pixels along (−ey, ex) */
  offset: number;
  /** centre-line slope: sideways pixels per pixel toward the elbow */
  slope: number;
  /** at the wrist, frame pixels; null when only one side of the arm could be seen */
  halfWidth: number | null;
  /** growth of the half-width per pixel toward the elbow */
  taper: number;
  /** 0..1 */
  quality: number;
  /** [x0, y0, x1, y1] in frame pixels, for the debug overlay */
  lines: [number, number, number, number][];
}

const SCANS = 12;
/** mean RGB step across the edge, in tone units (0..255) */
const MIN_CONTRAST = 12;
/**
 * Brightness → tone: a square root, as the eye does it, so the edge of a dark arm on a dark
 * background counts as much as one in daylight.
 */
const TONE = Float32Array.from({ length: 256 }, (_, v) => Math.sqrt(v * 255));
const MIN_INLIERS = 6;
/** tone distance from the middle of the arm at which what lies just inside an edge is hardly arm any more */
const SAME_ARM = 55;

/**
 * Finds both sides of the forearm. Scanlines are cast across the arm; on each side the strongest
 * colour step near the expected width is taken that still has the arm's own colour on its inner side,
 * then a straight line is fitted through each side's steps so stray edges (shadows, background,
 * veins) are outvoted. Needs no skin-colour model, so sleeves and any skin tone work alike.
 */
export function findArmEdges(frame: FrameSampler, input: ArmEdgeInput): ArmEdges | null {
  const { x, y, ex, ey, halfWidth, taper, reach, tolerance } = input;
  const s = frame.scale;
  const hw = halfWidth * s;
  if (hw < 4) return null;
  const nx = -ey;
  const ny = ex;
  const range = searchRange(hw, tolerance);

  const core = coreTone(frame, input);
  if (!core) return null;

  const sides: Hit[][] = [[], []];
  for (let i = 0; i < SCANS; i++) {
    const along = (reach * s * i) / (SCANS - 1);
    const ox = x * s + ex * along;
    const oy = y * s + ey * along;
    const here = searchRange(hw + taper * along, tolerance);
    for (const side of [0, 1]) {
      const dir = side ? -1 : 1;
      const step = strongestStep(frame, ox, oy, nx * dir, ny * dir, here, core);
      if (step) sides[side].push({ along, d: step.d * dir, contrast: step.contrast });
    }
  }
  const [p, n] = sides.map((hits) => fitLine(hits, hw));
  const arm = (p && n && pairSides(p, n, range)) ?? completeSide(p, n, hw);
  if (!arm) return null;
  const { right, left } = arm;

  const at = (along: number, d: number): [number, number] => [
    x + (ex * along + nx * d) / s,
    y + (ey * along + ny * d) / s,
  ];
  const lines = [0, 0.5, 1].map((t): [number, number, number, number] => {
    const along = t * reach * s;
    return [...at(along, left.at0 + left.slope * along), ...at(along, right.at0 + right.slope * along)];
  });
  return {
    offset: (right.at0 + left.at0) / 2 / s,
    slope: (right.slope + left.slope) / 2,
    halfWidth: arm.paired ? (right.at0 - left.at0) / 2 / s : null,
    taper: arm.paired ? (right.slope - left.slope) / 2 : taper,
    quality: arm.paired ? Math.min(right.quality, left.quality) : right.quality * 0.7,
    lines,
  };
}

interface Side {
  /** distance from the axis at the wrist (signed), and its change per pixel toward the elbow */
  at0: number;
  slope: number;
  quality: number;
}

interface Arm {
  right: Side;
  left: Side;
  /** both sides were seen, so the width is measured rather than assumed */
  paired: boolean;
}

/** The two sides, if they can belong to one arm: nearly parallel, and a plausible width apart. */
function pairSides(right: Side, left: Side, { min, max }: SearchRange): Arm | null {
  const width = (right.at0 - left.at0) / 2;
  const plausible = width >= min && width <= max && Math.abs(right.slope - left.slope) < 0.6;
  return plausible ? { right, left, paired: true } : null;
}

/**
 * One side may be lost in shadow or look like the background: the better one, plus the expected
 * width, still says where the arm is.
 */
function completeSide(right: Side | null, left: Side | null, hw: number): Arm | null {
  if (right && (!left || right.quality > left.quality)) return { right, left: { ...right, at0: right.at0 - 2 * hw }, paired: false };
  return left && { left, right: { ...left, at0: left.at0 + 2 * hw }, paired: false };
}

/** A colour step found on one scanline. */
interface Hit {
  along: number;
  /** signed distance from the axis */
  d: number;
  contrast: number;
}

/** Where a scanline looks for the arm's edge, low-res pixels from the axis. */
interface SearchRange {
  hw: number;
  tolerance: number;
  /** size of the colour windows compared on both sides of a step */
  win: number;
  min: number;
  max: number;
}

function searchRange(hw: number, tolerance: number): SearchRange {
  const win = clamp(Math.round(hw * 0.15), 2, 6);
  return {
    hw,
    tolerance,
    win,
    min: Math.max(win + 1, Math.floor(hw * (1 - 1.7 * tolerance))),
    max: Math.ceil(hw * (1 + 2.2 * tolerance)),
  };
}

/** The tone along the middle of the arm, per channel; null when it is out of frame. */
function coreTone(f: FrameSampler, { x, y, ex, ey, halfWidth, reach }: ArmEdgeInput) {
  const tones: number[][] = [[], [], []];
  for (let i = 0; i < SCANS; i++) {
    const along = (reach * i) / (SCANS - 1);
    for (const across of [-0.3, 0, 0.3]) {
      const d = across * halfWidth;
      const k = f.offset((x + ex * along - ey * d) * f.scale, (y + ey * along + ex * d) * f.scale);
      if (k >= 0) tones.forEach((channel, c) => channel.push(TONE[f.rgba[k + c]]));
    }
  }
  return tones[0].length ? tones.map(median) : null;
}

/**
 * Walks outward from (ox, oy) and returns the best colour step, weighted by the expected width and by
 * how much its inner side looks like the `core` of the arm.
 */
function strongestStep(
  f: FrameSampler,
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  { hw, tolerance, win, min, max }: SearchRange,
  core: number[],
) {
  const from = min - win;
  const len = max + win - from + 1;
  // prefix sums of the colour profile, so each window mean is O(1)
  const sum = new Float32Array((len + 1) * 3);
  let usable = len;
  for (let i = 0; i < len; i++) {
    const k = f.offset(ox + dx * (from + i), oy + dy * (from + i));
    if (k < 0) {
      usable = i;
      break;
    }
    for (let c = 0; c < 3; c++) sum[(i + 1) * 3 + c] = sum[i * 3 + c] + TONE[f.rgba[k + c]];
  }
  let best: { d: number; contrast: number } | null = null;
  let bestScore = 0;
  for (let i = win; i + win <= usable; i++) {
    let sq = 0;
    let foreign = 0;
    for (let c = 0; c < 3; c++) {
      const inside = (sum[i * 3 + c] - sum[(i - win) * 3 + c]) / win;
      const outside = (sum[(i + win) * 3 + c] - sum[i * 3 + c]) / win;
      sq += (outside - inside) ** 2;
      foreign += (inside - core[c]) ** 2;
    }
    const contrast = Math.sqrt(sq / 3);
    const d = from + i - 0.5;
    const off = (d / hw - 1) / tolerance;
    const score = contrast * Math.exp(-0.5 * off * off - foreign / (3 * SAME_ARM ** 2));
    if (contrast >= MIN_CONTRAST && score > bestScore) {
      bestScore = score;
      best = { d, contrast };
    }
  }
  return best;
}

/** Robust line d = at0 + slope·along: best-supported pair, then least squares on its inliers. */
function fitLine(hits: Hit[], hw: number): Side | null {
  if (hits.length < MIN_INLIERS) return null;
  const tol = Math.max(1.5, hw * 0.07);
  let inliers: Hit[] = [];
  for (let i = 0; i < hits.length; i++) {
    for (let j = i + 3; j < hits.length; j++) {
      const slope = (hits[j].d - hits[i].d) / (hits[j].along - hits[i].along);
      if (Math.abs(slope) > 0.8) continue;
      const set = hits.filter((h) => Math.abs(h.d - hits[i].d - slope * (h.along - hits[i].along)) < tol);
      if (set.length > inliers.length) inliers = set;
    }
  }
  if (inliers.length < MIN_INLIERS) return null;
  const ma = mean(inliers.map((h) => h.along));
  const md = mean(inliers.map((h) => h.d));
  let saa = 0;
  let sad = 0;
  for (const h of inliers) {
    saa += (h.along - ma) ** 2;
    sad += (h.along - ma) * (h.d - md);
  }
  const slope = sad / Math.max(saa, 1e-6);
  const contrast = Math.min(1, median(inliers.map((h) => h.contrast)) / 40);
  return { at0: md - slope * ma, slope, quality: (inliers.length / SCANS) * (0.4 + 0.6 * contrast) };
}
