/**
 * Scene lighting estimate: the frame is shrunk to 32×18 px; its average brightness and tint
 * drive the 3D lights and reflection strength, so the watch dims in a dark room and warms
 * under warm light.
 */
export class LightEstimator {
  /** smoothed scene luminance, 0..1 */
  luminance = 0.45;
  /** normalised tint (max channel = 1) */
  tint: [number, number, number] = [1, 1, 1];

  private ctx: CanvasRenderingContext2D;

  constructor() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 18;
    this.ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  }

  sample(source: CanvasImageSource) {
    try {
      this.ctx.drawImage(source, 0, 0, 32, 18);
      const d = this.ctx.getImageData(0, 0, 32, 18).data;
      let r = 0, g = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
      }
      const n = (d.length / 4) * 255;
      r /= n; g /= n; b /= n;
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      this.luminance += (lum - this.luminance) * 0.2;
      const m = Math.max(r, g, b, 1e-3);
      this.tint = [r / m, g / m, b / m];
    } catch {
      /* source not ready */
    }
  }

  /** light multiplier derived from the scene brightness */
  get intensity() {
    return Math.min(1.1, Math.max(0.45, this.luminance / 0.5));
  }
}
