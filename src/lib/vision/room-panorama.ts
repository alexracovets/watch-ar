import type { Vec3 } from '@/lib/math/vec3';
import { norm } from '@/lib/math/vec3';
import type { FrameSampler } from './frame-sampler';

export const PANORAMA_WIDTH = 128;
export const PANORAMA_HEIGHT = 64;
/** the frame is boiled down to this many patches of colour */
const COLUMNS = 16;
const ROWS = 12;
/** every how many pixels of the low-res frame are looked at */
const STRIDE = 3;
/** share of a new frame in the remembered room: reflections should drift, not jump */
const UPDATE = 0.35;
/** a patch this much brighter than the average is a lamp or a window, and shines accordingly */
const LAMP = 1.6;
const LAMP_BOOST = 3;
/** brightness of an average patch */
const BASE = 0.28;

/** Soft boxes of a watch photographer: what the camera cannot see, yet every watch reflects. */
const SOFT_BOXES: { at: Vec3; size: number; edge: number; power: number }[] = [
  { at: norm([-0.35, 0.85, 0.5]), size: 0.38, edge: 0.15, power: 3.5 }, // ceiling light
  { at: norm([-0.8, 0.25, 0.65]), size: 0.2, edge: 0.06, power: 4.5 }, // window, to the left of the viewer
  { at: norm([0.95, 0.1, 0.2]), size: 0.3, edge: 0.3, power: 1.2 }, // something pale on the right
];

/**
 * The room as the watch reflects it, in equal-area-ish longitude and latitude. The camera only shows
 * what is behind the watch; the same colours are taken to surround it, plus the lights above and
 * beside the viewer. Relative to the average, because the overall brightness and tint are applied
 * to the whole watch elsewhere (see LightEstimator).
 */
export class RoomPanorama {
  /** linear RGBA, rows from the bottom up */
  readonly data = new Float32Array(PANORAMA_WIDTH * PANORAMA_HEIGHT * 4);
  /** linear RGB of the patches, relative to their average */
  private readonly patches = new Float32Array(COLUMNS * ROWS * 3).fill(1);
  private readonly boxes = softBoxLight();

  constructor() {
    this.paint(false);
  }

  /** Take in another frame. @param mirror whether the picture is shown flipped */
  update(pixels: FrameSampler, mirror: boolean) {
    const { w, h, rgba } = pixels;
    if (!w) return;
    const sum = new Float32Array(this.patches.length);
    const count = new Uint16Array(COLUMNS * ROWS);
    const mean = [0, 0, 0];
    for (let y = 0; y < h; y += STRIDE) {
      const row = Math.floor((y * ROWS) / h) * COLUMNS;
      for (let x = 0; x < w; x += STRIDE) {
        const patch = row + Math.floor((x * COLUMNS) / w);
        const at = (y * w + x) * 4;
        for (let c = 0; c < 3; c++) sum[patch * 3 + c] += (rgba[at + c] / 255) ** 2.2;
        count[patch]++;
      }
    }
    for (let i = 0; i < sum.length; i++) {
      sum[i] /= Math.max(1, count[Math.floor(i / 3)]);
      mean[i % 3] += sum[i] / (COLUMNS * ROWS);
    }
    for (let i = 0; i < sum.length; i++) {
      const relative = sum[i] / Math.max(mean[i % 3], 0.01);
      const lamp = Math.max(0, relative - LAMP) * LAMP_BOOST;
      this.patches[i] += (Math.min(relative + lamp, 12) - this.patches[i]) * UPDATE;
    }
    this.paint(mirror);
  }

  private paint(mirror: boolean) {
    for (let j = 0, k = 0; j < PANORAMA_HEIGHT; j++) {
      const row = ((PANORAMA_HEIGHT - 1 - j) / (PANORAMA_HEIGHT - 1)) * (ROWS - 1);
      for (let i = 0; i < PANORAMA_WIDTH; i++, k++) {
        const [x, y, z] = direction(i, j);
        // rooms are lit from above: without dark floors, metal looks like grey paint
        const height = 0.95 + 0.45 * y;
        // the half behind the viewer shows the same room, like a folded picture
        const across = 0.5 + Math.atan2(x, Math.abs(z)) / Math.PI;
        const column = (mirror ? 1 - across : across) * (COLUMNS - 1);
        for (let c = 0; c < 3; c++) this.data[k * 4 + c] = BASE * height * this.patchAt(column, row, c) + this.boxes[k];
        this.data[k * 4 + 3] = 1;
      }
    }
  }

  private patchAt(column: number, row: number, channel: number) {
    const x = Math.min(Math.floor(column), COLUMNS - 2);
    const y = Math.min(Math.floor(row), ROWS - 2);
    const fx = column - x;
    const fy = row - y;
    const at = (dx: number, dy: number) => this.patches[((y + dy) * COLUMNS + x + dx) * 3 + channel];
    return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
  }
}

/** where a texel of the panorama lies: x right, y up, z toward the viewer (three.js' convention) */
function direction(i: number, j: number): Vec3 {
  const longitude = ((i + 0.5) / PANORAMA_WIDTH - 0.5) * 2 * Math.PI;
  const latitude = ((j + 0.5) / PANORAMA_HEIGHT - 0.5) * Math.PI;
  const flat = Math.cos(latitude);
  return [flat * Math.cos(longitude), Math.sin(latitude), flat * Math.sin(longitude)];
}

function softBoxLight() {
  const light = new Float32Array(PANORAMA_WIDTH * PANORAMA_HEIGHT);
  for (let j = 0, k = 0; j < PANORAMA_HEIGHT; j++) {
    for (let i = 0; i < PANORAMA_WIDTH; i++, k++) {
      const [x, y, z] = direction(i, j);
      for (const { at, size, edge, power } of SOFT_BOXES) {
        const away = Math.acos(Math.min(1, x * at[0] + y * at[1] + z * at[2]));
        const t = Math.min(1, Math.max(0, (size + edge - away) / edge));
        light[k] += power * t * t * (3 - 2 * t);
      }
    }
  }
  return light;
}
