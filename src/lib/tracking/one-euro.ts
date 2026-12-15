// One-Euro filter (Casiez et al. 2012): an adaptive low-pass that smooths heavily when the
// signal is still and lightly when it moves fast, so the overlay neither jitters nor lags.
class LowPass {
  y: number | null = null;
  filter(x: number, a: number) {
    this.y = this.y === null ? x : a * x + (1 - a) * this.y;
    return this.y;
  }
}

const alpha = (cutoff: number, dt: number) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

export class OneEuro {
  private x = new LowPass();
  private dx = new LowPass();
  private last: number | null = null;

  constructor(
    public minCutoff = 1.5,
    public beta = 0.02,
    public dCutoff = 1.0,
  ) {}

  reset() {
    this.x = new LowPass();
    this.dx = new LowPass();
    this.last = null;
  }

  /** @param t timestamp in milliseconds */
  filter(v: number, t: number) {
    if (this.last === null) {
      this.last = t;
      this.dx.y = 0;
      return this.x.filter(v, 1);
    }
    const dt = Math.max(1e-3, (t - this.last) / 1000);
    this.last = t;
    const prev = this.x.y ?? v;
    const d = this.dx.filter((v - prev) / dt, alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(d);
    return this.x.filter(v, alpha(cutoff, dt));
  }
}
