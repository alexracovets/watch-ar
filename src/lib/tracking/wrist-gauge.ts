import { angleDiff, clamp } from '@/lib/math/scalar';

/** weight of the default width and of the default thickness ratio, in good frames */
const PRIOR_WIDTH = 3;
const PRIOR_RATIO = 20;
/** metres; outside this range it is a shadow or a sleeve, not a wrist (palms are a fixed size here) */
const MIN_HALF_WIDTH = 0.025;
const MAX_HALF_WIDTH = 0.042;
/** evidence is capped here, so a wrong early estimate can still be corrected */
const MAX_WEIGHT = 200;

/** Perimeter of an ellipse with semi-axes a and b (Ramanujan). */
export const ellipsePerimeter = (a: number, b: number) =>
  Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));

/** average adult wrist circumference: the guess until the arm is measured */
export const AVERAGE_WRIST_CM = 16.5;

/**
 * Likeliest real circumference of a measured wrist, in cm. One camera cannot tell a big hand from a
 * near one, so the measurement is only as good as the assumed hand size (some ±10%); meeting the
 * average wrist half-way halves that error.
 */
export const likelyWristCm = ({ a, b }: { a: number; b: number }) =>
  Math.sqrt(AVERAGE_WRIST_CM * ellipsePerimeter(a, b) * 100);

/** Half-width of a wrist from its circumference and thickness ratio, in the same unit. */
export const halfWidthOf = (circumference: number, thick: number) => circumference / ellipsePerimeter(1, thick);

/**
 * Learns the wrist's cross-section from its silhouette. An ellipse with semi-axes a (width) and
 * b (thickness), turned by φ, looks √(a²cos²φ + b²sin²φ) wide, which is linear in a² and b²: so
 * least squares over many frames gives both as the wrist turns. Because evidence adds up, the
 * size settles in about a second and then stays put instead of breathing with every frame.
 */
export class WristGauge {
  private m = [0, 0, 0]; // [Σcc, Σcs, Σss]
  private v = [0, 0]; // [Σcw², Σsw²]
  private weight = 0;
  private prior = { a: 0.028, b: 0.019 };

  reset() {
    this.m = [0, 0, 0];
    this.v = [0, 0];
    this.weight = 0;
  }

  setPrior(a: number, thick: number) {
    this.prior = { a, b: a * thick };
  }

  /** 0..1: how settled the measurement is */
  get confidence() {
    return clamp(this.weight / 10, 0, 1);
  }

  /** @param width measured half-width in metres, @param turn rotation about the arm (radians) */
  add(width: number, turn: number, quality: number) {
    const c = Math.cos(turn) ** 2;
    const s = 1 - c;
    const off = width / this.visibleHalfWidth(turn) - 1;
    // outliers count less the surer we are
    const w = quality / (1 + (off / (0.3 - 0.2 * this.confidence)) ** 2);
    const keep = Math.min(1, MAX_WEIGHT / (this.weight + w));
    this.m = [this.m[0] * keep + w * c * c, this.m[1] * keep + w * c * s, this.m[2] * keep + w * s * s];
    this.v = [this.v[0] * keep + w * c * width * width, this.v[1] * keep + w * s * width * width];
    this.weight = this.weight * keep + w;
  }

  /** how wide the wrist looks (half-width, metres) when turned about the arm */
  visibleHalfWidth(turn: number) {
    const { a, b } = this.size;
    return Math.hypot(a * Math.cos(turn), b * Math.sin(turn));
  }

  /** how far the arm has turned from `turn` when its skin went round by `roll`, as if it were round */
  turnedBy(turn: number, roll: number) {
    const { a, b } = this.size;
    const seen = Math.atan2(b * Math.sin(turn), a * Math.cos(turn)) + roll;
    return angleDiff(Math.atan2(a * Math.sin(seen), b * Math.cos(seen)), turn);
  }

  /** semi-axes in metres */
  get size() {
    const { a, b } = this.prior;
    // Until the wrist is seen from the side, the ratio prior ties the thickness to the measured width.
    const r2 = (b / a) ** 2;
    const m0 = this.m[0] + PRIOR_WIDTH + PRIOR_RATIO * r2 * r2;
    const m1 = this.m[1] - PRIOR_RATIO * r2;
    const m2 = this.m[2] + PRIOR_RATIO;
    const v0 = this.v[0] + PRIOR_WIDTH * a * a;
    const v1 = this.v[1];
    const det = m0 * m2 - m1 * m1;
    const A = clamp(Math.sqrt(Math.max((v0 * m2 - v1 * m1) / det, 1e-6)), MIN_HALF_WIDTH, MAX_HALF_WIDTH);
    const B = clamp(Math.sqrt(Math.max((v1 * m0 - v0 * m1) / det, 1e-6)), 0.5 * A, 0.95 * A);
    return { a: A, b: B };
  }
}
