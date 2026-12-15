import { angleDiff, clamp } from '@/lib/math/scalar';

const DEG = Math.PI / 180;
/** a disagreement this small is noise and smoothed heavily; from the larger one on it is movement */
const NOISE = 2 * DEG;
const MOVEMENT = 12 * DEG;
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
 * Already this far off is suspicious when the detector hardly recognises the hand, as just before losing it,
 * and the skin was seen to stay where it was.
 */
const DOUBTFUL = 20 * DEG;
const POOR_SCORE = 0.8;
/** a rotation of the skin slower than this is as likely noise, per second… */
const SKIN_NOISE = 45 * DEG;
/** …and than this much more while the landmarks keep saying that nothing turns */
const QUIET_NOISE = 250 * DEG;
/** landmarks that change more slowly than this, per second, say so; it counts for about this long */
const QUIET_RATE = 80 * DEG;
const QUIET_S = 0.3;
/** skin and landmarks that disagree by this much do not see the same rotation */
const DISAGREEMENT = 12 * DEG;

/** What the skin of the arm shows of its rotation since the last frame: radians, and 0..1. */
export interface SeenTurn {
  by: number;
  certainty: number;
}

/**
 * Rotation of the wrist about the arm, with its speed. The landmarks say which way the wrist is
 * turned, but not in every frame, and some frames late: the moving skin, or failing that the speed,
 * bridges that gap. The speed also tells the rest of the tracker when the arm looks narrower because it
 * turns and not because it moves away.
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

  /** the landmarks' last word */
  private measured: number | null = null;
  /** 0..1: they have been saying that nothing turns */
  private quiet = 0;
  /** how far the skin went round since the latest `mark`, and between the two before; null if unseen */
  private rolled: number | null = null;
  private rolledBefore: number | null = null;
  /** 0..1: how well the skin has been showing what the landmarks then confirmed */
  private trust = 0.5;
  /** how surely the rotation was seen in this frame: then its speed is known already */
  private witnessed = 0;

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
    this.rolledBefore = this.rolled;
    this.rolled = 0;
  }

  predict(dt: number, seen: SeenTurn | null) {
    const speed = Math.abs(angleDiff(this.angle, this.previous)) / dt;
    this.speed += (speed - this.speed) * (1 - Math.exp(-dt / SPEED_S));
    this.previous = this.angle;

    this.witnessed = seen ? seen.certainty * this.trust : 0;
    let by = this.rate * dt * (1 - this.witnessed);
    if (seen) {
      const noise = (SKIN_NOISE + QUIET_NOISE * this.quiet) * dt;
      by += (seen.by * seen.by ** 2 * this.witnessed) / (seen.by ** 2 + noise ** 2);
    }
    this.rolled = seen && this.rolled !== null ? this.rolled + seen.by : null;
    this.quiet *= Math.exp(-dt / QUIET_S);
    this.angle += by;
    this.carried += by;
    this.rate = clamp((by / dt) * Math.exp(-dt / COAST), -MAX_RATE, MAX_RATE);
  }

  /** The arm looks as it did when it was turned like this: take back what has drifted since. */
  settle(angle: number) {
    this.angle += angleDiff(angle, this.angle) * 0.3;
    return this.angle;
  }

  /**
   * @param measured the landmarks' turn; @param delayed it was true at the last `mark`
   * @param interval seconds since the previous one; @param smoothing 0..1; @param score of the hand it is from
   */
  observe(measured: number, delayed: boolean, interval: number, smoothing: number, score: number) {
    if (this.measured !== null) this.compare(angleDiff(measured, this.measured), interval);
    this.measured = measured;

    const error = angleDiff(measured, this.angle - (delayed ? this.carried : 0));
    const far = Math.abs(error);
    // out of the blue, at rest, it is more likely a slip of the detector: wait for another one
    const rolled = delayed ? this.rolledBefore : this.rolled;
    const skinRests = rolled !== null && Math.abs(rolled) < DOUBTFUL / 2;
    if (far > (score < POOR_SCORE && skinRests ? DOUBTFUL : LOST) && this.calm > 0.5 && !this.doubted) {
      this.doubted = true;
      return;
    }
    if (far > LOST) {
      this.start(measured);
      return;
    }
    this.doubted = false;
    const movement = clamp((Math.abs(error) - NOISE) / (MOVEMENT - NOISE), 0, 1);
    const still = 0.8 * Math.pow(0.1, smoothing);
    this.angle += error * (still + (1 - still) * movement);
    this.rate = clamp(this.rate + (0.15 * (1 - this.witnessed) * movement * error) / interval, -MAX_RATE, MAX_RATE);
  }

  /** Learn from how far the landmarks turned since their last word: is it still, and was the skin right? */
  private compare(step: number, interval: number) {
    const still = Math.exp(-((step / interval / QUIET_RATE) ** 2));
    this.quiet += (still - this.quiet) * 0.5;
    if (this.rolledBefore === null) return;
    const agreement = Math.exp(-(((step - this.rolledBefore) / DISAGREEMENT) ** 2));
    // at rest the two agree without proving anything
    const telling = Math.min(1, Math.max(Math.abs(step), Math.abs(this.rolledBefore)) / DISAGREEMENT);
    this.trust += (agreement - this.trust) * 0.2 * telling;
  }
}
