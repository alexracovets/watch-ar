/** low-res size: the same number of pixels, and so the same cost, whichever way a phone is held */
const AREA = 320 * 180;
export const LEVELS = 4;

export interface GrayLevel {
  w: number;
  h: number;
  data: Float32Array;
}

/** brightness between the pixels; NaN outside the image */
export function bilinear(img: GrayLevel, x: number, y: number) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 + 1 >= img.w || y0 + 1 >= img.h) return NaN;
  const fx = x - x0;
  const fy = y - y0;
  const i = y0 * img.w + x0;
  const d = img.data;
  return (d[i] * (1 - fx) + d[i + 1] * fx) * (1 - fy) + (d[i + img.w] * (1 - fx) + d[i + img.w + 1] * fx) * fy;
}

/**
 * One low-res readback per video frame, shared by everything that looks at pixels: brightness and
 * tint for the lighting, RGB for the arm edges, and a grey pyramid for the motion tracker.
 */
export class FrameSampler {
  w = 0;
  h = 0;
  /** low-res pixels per frame pixel */
  scale = 1;
  rgba: Uint8ClampedArray = new Uint8ClampedArray(0);
  /** grey pyramid of this frame (level 0 = full low-res size) and of the one before */
  gray: GrayLevel[] = [];
  previousGray: GrayLevel[] | null = null;

  private readonly ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;

  sample(source: CanvasImageSource, frameW: number, frameH: number) {
    const w = Math.round(Math.sqrt((AREA * frameW) / frameH));
    const h = Math.round((w * frameH) / frameW);
    const resized = w !== this.w || h !== this.h;
    if (resized) {
      this.ctx.canvas.width = w;
      this.ctx.canvas.height = h;
      this.w = w;
      this.h = h;
    }
    this.scale = w / frameW;
    this.ctx.drawImage(source, 0, 0, w, h);
    this.rgba = this.ctx.getImageData(0, 0, w, h).data;

    // two pyramids take turns, so frames leave no garbage behind
    const spare = resized ? null : this.previousGray;
    this.previousGray = resized || !this.gray.length ? null : this.gray;
    this.gray = spare ?? allocatePyramid(w, h);
    fillPyramid(this.gray, this.rgba);
  }

  /** a copy of this frame's grey pyramid, to compare a later frame with */
  keepGray = (): GrayLevel[] => this.gray.map((level) => ({ ...level, data: level.data.slice() }));

  /** index of the pixel nearest to (x, y) in `rgba`, or −1 outside the frame */
  offset(x: number, y: number) {
    const X = Math.round(x);
    const Y = Math.round(y);
    return X < 0 || Y < 0 || X >= this.w || Y >= this.h ? -1 : (Y * this.w + X) * 4;
  }

  /** mean colour of the frame, 0..255 per channel; mid-grey before the first one */
  meanColor(): [number, number, number] {
    if (!this.rgba.length) return [128, 128, 128];
    const sum: [number, number, number] = [0, 0, 0];
    const stride = 4 * 7; // every 7th pixel is plenty
    let n = 0;
    for (let i = 0; i < this.rgba.length; i += stride, n++) {
      for (let c = 0; c < 3; c++) sum[c] += this.rgba[i + c];
    }
    return [sum[0] / n, sum[1] / n, sum[2] / n];
  }
}

function allocatePyramid(w: number, h: number): GrayLevel[] {
  return Array.from({ length: LEVELS }, (_, l) => ({ w: w >> l, h: h >> l, data: new Float32Array((w >> l) * (h >> l)) }));
}

function fillPyramid(levels: GrayLevel[], rgba: Uint8ClampedArray) {
  const base = levels[0].data;
  for (let i = 0, j = 0; i < base.length; i++, j += 4) {
    base[i] = 0.299 * rgba[j] + 0.587 * rgba[j + 1] + 0.114 * rgba[j + 2];
  }
  for (let l = 1; l < levels.length; l++) {
    const src = levels[l - 1];
    const { w, h, data } = levels[l];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = 2 * y * src.w + 2 * x;
        data[y * w + x] = (src.data[i] + src.data[i + 1] + src.data[i + src.w] + src.data[i + src.w + 1]) / 4;
      }
    }
  }
}
