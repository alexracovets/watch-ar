import { createContext2D, resize, type Frame } from '@/lib/canvas';
import type { WristSpot } from './types';

/** the band that is painted over, along the arm from the wrist's centre, in half-widths: toward the elbow and the hand */
const BACK = 3;
const FRONT = -0.2;
/** how far to either side of the arm's middle, in half-widths */
const ASIDE = 1.6;
/** the skin from the one end is blended into that from the other in this many steps */
const STEPS = 12;

/**
 * Paints a bare wrist over whatever is worn on it. To the landmarker, a watch or a wide bracelet cuts the
 * hand off, and it often does not see a fist behind one at all. The skin just before and just behind
 * the band is stretched over it.
 */
export class WristEraser {
  private readonly picture = createContext2D({ alpha: false });
  /** the skin at either end of the band, as a strip across the arm */
  private readonly strip = createContext2D({ alpha: false });

  erase(frame: Frame, { x, y, angle, halfWidth }: WristSpot) {
    const { picture } = this;
    resize(picture, frame.width, frame.height);
    picture.setTransform(1, 0, 0, 1, 0, 0);
    picture.drawImage(frame, 0, 0);

    const tall = Math.max(8, Math.round(2 * ASIDE * halfWidth));
    const length = (BACK + FRONT) * halfWidth;
    const paint = (from: number, alphaAt: (share: number) => number) => {
      this.cut(frame, { x, y, angle }, from, tall);
      for (let i = 0; i < STEPS; i++) {
        picture.globalAlpha = alphaAt((i + 0.5) / STEPS);
        picture.drawImage(this.strip.canvas, 0, 0, 2, tall, -BACK * halfWidth + (length * i) / STEPS, -tall / 2, length / STEPS + 1, tall);
      }
    };
    picture.translate(x, y);
    picture.rotate(angle);
    paint(-BACK * halfWidth - 2, () => 1);
    paint(FRONT * halfWidth + 2, (share) => share);
    picture.globalAlpha = 1;
    return picture.canvas;
  }

  /** Take the strip of the frame that lies across the arm `along` pixels from the wrist. */
  private cut(frame: Frame, { x, y, angle }: Pick<WristSpot, 'x' | 'y' | 'angle'>, along: number, tall: number) {
    const { strip } = this;
    resize(strip, 2, tall);
    strip.setTransform(1, 0, 0, 1, 1 - along, tall / 2);
    strip.rotate(-angle);
    strip.translate(-x, -y);
    strip.drawImage(frame, 0, 0);
  }
}
