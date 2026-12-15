import { angleDiff, clamp } from '@/lib/math/scalar';

const DEG = Math.PI / 180;
/** a disagreement this small is noise and smoothed heavily; from the larger one on it is movement */
const NOISE = 4 * DEG;
const MOVEMENT = 18 * DEG;
const MAX_RATE = 420 * DEG;
/**
 * How long a rotation carries on by itself when nothing is measured, seconds. A wrist stops as suddenly
 * as it starts: with a longer one the watch swings past and comes back, worse than trailing a little.
 */
const COAST = 0.07;
/** the speed is averaged over about this long, to tell a turning wrist from one at rest, seconds */
const SPEED_S = 0.12;
/** so far off that the filter has lost the wrist, and starts again from the measurement */
const LOST = 80 * DEG;

/**
 * Rotation of the wrist about the arm, with its speed. The landmarks say which way the wrist is
 * turned, but some frames late: the speed bridges that gap, and tells the rest of the tracker when the
 * arm looks narrower because it turns and not because it moves away.
 */
export class TurnFilter {
  angle = 0;
  /** radians per second */
  rate = 0;
  /** how far the rotation was carried on since the frame the detector is working on */
  private carried = 0;
  /** how fast the angle has really been changing, corrections included, radians per second */
  private speed = 0;
  private previous = 0;
  /** the last measurement was too far off to believe at once */
  private doubted = false;

  start(angle: number) {
    this.angle = this.previous = angle;
    this.rate = this.speed = 0;
    this.doubted = false;
  }

  /** 0 while turning fast .. 1 at rest */
  get calm() {
    return Math.exp(-((this.speed / (60 * DEG)) ** 2));
  }

  /** The detector starts on this frame now. */
  mark() {
    this.carried = 0;
  }

  predict(dt: number) {
    const speed = Math.abs(angleDiff(this.angle, this.previous)) / dt;
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt / SPEED_S));
    this.previous = this.angle;
    this.angle += this.rate * dt;
    this.carried += this.rate * dt;
    this.rate *= Math.exp(-dt / COAST);
  }

  /**
   * @param measured the landmarks' turn; @param delayed it was true at the last `mark`
   * @param interval seconds since the previous one; @param smoothing 0..1
   */
  observe(measured: number, delayed: boolean, interval: number, smoothing: number) {
    const error = angleDiff(measured, this.angle - (delayed ? this.carried : 0));
    if (Math.abs(error) > LOST) {
      // out of the blue, at rest, it is more likely a slip of the detector: wait for another one
      const doubtful = this.calm > 0.5 && !this.doubted;
      if (doubtful) this.doubted = true;
      else this.start(measured);
      return;
    }
    this.doubted = false;
    const movement = clamp((Math.abs(error) - NOISE) / (MOVEMENT - NOISE), 0, 1);
    const still = 0.45 * Math.pow(0.1, smoothing);
    this.angle += error * (still + (0.8 - still) * movement);
    this.rate = clamp(this.rate + (0.15 * movement * error) / interval, -MAX_RATE, MAX_RATE);
  }
}
