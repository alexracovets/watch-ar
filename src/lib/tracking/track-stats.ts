import type { TrackingBasis, WristTracker } from './wrist-tracker';

/** Running summary of a tracking session: how often there was a pose, what it rested on, how calm it was. */
export class TrackStats {
  private frames = 0;
  private shown = 0;
  private basis: Record<TrackingBasis, number> = { hand: 0, image: 0, hold: 0 };
  private twitch = 0;
  private steps = 0;
  private trail: [number, number][] = [];

  reset() {
    Object.assign(this, new TrackStats());
  }

  add({ state, basis, opacity }: WristTracker) {
    this.frames++;
    if (!state || opacity === 0) {
      this.trail = [];
      return;
    }
    this.shown++;
    this.basis[basis]++;
    this.trail = [...this.trail.slice(-2), [state.x, state.y]];
    if (this.trail.length < 3) return;
    // a smooth movement has nearly equal steps; what is left over is twitching
    const [a, b, c] = this.trail;
    this.twitch += Math.hypot(a[0] - 2 * b[0] + c[0], a[1] - 2 * b[1] + c[1]);
    this.steps++;
  }

  get summary() {
    const share = (n: number) => `${Math.round((100 * n) / Math.max(1, this.frames))}%`;
    const { hand, image, hold } = this.basis;
    return `shown ${share(this.shown)} (hand ${share(hand)}, image ${share(image)}, hold ${share(hold)}) · twitch ${(this.twitch / Math.max(1, this.steps)).toFixed(1)} px · ${this.frames} frames`;
  }
}
