export type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** A picture whose size is known; what the detector reads. */
export type Frame = HTMLCanvasElement | OffscreenCanvas | ImageBitmap;

/** 2D context of a new off-screen canvas, on the page or in a worker. */
export function createContext2D(options?: CanvasRenderingContext2DSettings): Context2D {
  const canvas = typeof document === 'undefined' ? new OffscreenCanvas(1, 1) : document.createElement('canvas');
  return canvas.getContext('2d', options) as Context2D;
}

/** Resizing clears a canvas, so only do it when the size really changes. */
export function resize({ canvas }: Context2D, width: number, height: number) {
  if (canvas.width === width && canvas.height === height) return false;
  canvas.width = width;
  canvas.height = height;
  return true;
}
