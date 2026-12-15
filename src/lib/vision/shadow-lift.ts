import { createContext2D, resize, type Frame } from '@/lib/canvas';

/** mean frame brightness (0..255) below which the detector gets a brightened copy: once, twice */
const DIM = 60;
const DARK = 30;

/**
 * Brightened copy of a dark frame for the hand detector, which barely sees a dim fist. Only the
 * detector uses it; the picture on screen stays as it is.
 */
export class ShadowLift {
  private readonly ctx = createContext2D({ alpha: false });

  /** @param color mean colour of the frame, 0..255 per channel */
  apply(frame: Frame, [r, g, b]: [number, number, number]): Frame {
    const brightness = (r + g + b) / 3;
    if (brightness >= DIM) return frame;
    const { canvas } = this.ctx;
    resize(this.ctx, frame.width, frame.height);
    this.ctx.globalCompositeOperation = 'copy';
    this.ctx.drawImage(frame, 0, 0);
    // screening a picture with itself doubles the shadows without clipping the highlights
    this.ctx.globalCompositeOperation = 'screen';
    for (let i = brightness < DARK ? 2 : 1; i > 0; i--) this.ctx.drawImage(canvas, 0, 0);
    return canvas;
  }
}
