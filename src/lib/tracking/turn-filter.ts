import { angleDiff, clamp } from '@/lib/math/scalar';

const DEG = Math.PI / 180;
/** a disagreement this small is noise and smoothed heavily; from the larger one on it is movement */
const NOISE = 6 * DEG;
const MOVEMENT = 25 * DEG;
const MAX_RATE = 420 * DEG;
/** how long a rotation carries on by itself when nothing is measured, seconds */
const COAST = 0.2;
/** a half-way-round disagreement has to be seen this many times in a row */
const JUMP = 80 * DEG;
const JUMP_COUNT = 2;
/** outline width says little below this difference in cos² of the turn: about 6% of the width */
const OUTLINE_NOISE = 0.22;

/**
 * Rotation of the wrist about the arm, with its speed. The landmarks say which way the wrist is
 * turned, but late, and near the side view they hang behind by tens of degrees. The outline of the
 * arm is the opposite: it narrows the moment an oval wrist turns, but cannot tell left from right.
 * Knowing the speed lets one filter use both.
 */
export class TurnFilter {
  angle = 0;
  /** radians per second */
  rate = 0;
  private jumps = 0;

  start(angle: number) {
    this.angle = angle;
    this.rate = 0;
    this.jumps = 0;
  }

  /** 0 while turning fast .. 1 at rest */
  get calm() {
    return Math.exp(-((this.rate / (60 * DEG)) ** 2));
  }

  predict(dt: number) {
    this.angle += this.rate * dt;
    this.rate *= Math.exp(-dt / COAST);
  }

  /**
   * @param measured the landmarks' turn; @param age how many seconds ago it was true
   * @param interval seconds since the previous one; @param smoothing 0..1
   * @returns false if the measurement was not believed
   */
  observe(measured: number, age: number, interval: number, smoothing: number) {
    const error = angleDiff(measured, this.angle - this.rate * age);
    if (Math.abs(error) > JUMP && ++this.jumps < JUMP_COUNT) return false;
    if (Math.abs(error) > JUMP) {
      this.start(this.angle + error);
      return true;
    }
    this.jumps = 0;
    const movement = clamp((Math.abs(error) - NOISE) / (MOVEMENT - NOISE), 0, 1);
    const still = 0.45 * Math.pow(0.1, smoothing);
    this.angle += error * (still + (0.6 - still) * movement);
    this.push((0.35 * movement * error) / interval);
    return true;
  }

  /** @param cos2 cos² of the turn according to the width of the arm's outline, right now */
  observeOutline(cos2: number, dt: number) {
    const surplus = Math.abs(cos2 - Math.cos(this.angle) ** 2) - OUTLINE_NOISE;
    if (surplus <= 0) return;
    const from = Math.acos(Math.sqrt(cos2));
    // four angles look this wide: the nearest one, or the next one in the direction of the movement
    const errors = [from, -from, Math.PI - from, from - Math.PI].map((angle) => angleDiff(angle, this.angle));
    const ahead = Math.abs(this.rate) > 40 * DEG ? errors.filter((e) => e * this.rate >= 0 && Math.abs(e) < Math.PI / 2) : [];
    const error = (ahead.length ? ahead : errors).reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
    const gain = Math.min(0.5, surplus);
    this.angle += error * gain;
    this.push((0.25 * gain * error) / dt);
  }

  private push(rate: number) {
    this.rate = clamp(this.rate + rate, -MAX_RATE, MAX_RATE);
  }
}
