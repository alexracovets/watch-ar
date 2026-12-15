import type { Vec3 } from '@/lib/math/vec3';
import { palmScale } from './palm-fit';
import type { Point3 } from './types';
import weights from './wrist-net.weights.json';

/**
 * Two tiny networks that read the wrist out of MediaPipe's hand landmarks. The landmarks have
 * systematic errors (seen from the side, a hand turned by 70° is reported as 40°), which no
 * filtering removes. The networks have learned them from rendered hands whose true pose is known;
 * see tools/wrist-net.
 */

interface LayerData {
  inputs: number;
  outputs: number;
  /** what one step of the stored integers is worth */
  step: number;
  /** base64 of little-endian int16: the weight rows, then the biases */
  data: string;
}

class Network {
  private readonly layers;

  constructor(layers: LayerData[]) {
    this.layers = layers.map(({ inputs, outputs, step, data }) => {
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const values = Float32Array.from(new Int16Array(bytes.buffer), (v) => v * step);
      return { inputs, outputs, weights: values.subarray(0, inputs * outputs), biases: values.subarray(inputs * outputs) };
    });
  }

  run(input: Float32Array) {
    let values = input;
    this.layers.forEach(({ inputs, outputs, weights: w, biases }, l) => {
      const next = new Float32Array(outputs);
      for (let j = 0; j < outputs; j++) {
        let sum = biases[j];
        for (let i = 0; i < inputs; i++) sum += w[j * inputs + i] * values[i];
        const last = l === this.layers.length - 1;
        next[j] = last || sum > 0 ? sum : 0.05 * sum;
      }
      values = next;
    });
    return values;
  }
}

let networks: { pose: Network; side: Network } | null = null;
const load = () => (networks ??= { pose: new Network(weights.pose), side: new Network(weights.side) });

/**
 * The landmarks as the networks know them: as a right hand, from the wrist, fingers to the right,
 * in units of the palm. Whatever is left is the pose and the shape of the hand.
 */
function normalise(lm: Point3[], wlm: Point3[], right: boolean) {
  const flip = right ? 1 : -1;
  const knuckles = [5, 9, 13, 17];
  const dx = (knuckles.reduce((a, i) => a + lm[i].x, 0) / 4 - lm[0].x) * flip;
  const dy = knuckles.reduce((a, i) => a + lm[i].y, 0) / 4 - lm[0].y;
  const angle = Math.atan2(dy, dx);
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const pxPerMeter = palmScale(lm);

  const input = new Float32Array(weights.mean.length);
  let n = 0;
  for (const [points, unit] of [[lm, 10 / pxPerMeter], [wlm, 10]] as const) {
    for (let i = 1; i < 21; i++) {
      const x = (points[i].x - points[0].x) * flip;
      const y = points[i].y - points[0].y;
      for (const v of [x * c + y * s, y * c - x * s, points[i].z - points[0].z]) {
        input[n] = Math.max(-6, Math.min(6, (v * unit - weights.mean[n]) / weights.deviation[n]));
        n++;
      }
    }
  }
  /** a vector in the networks' axes → raw image axes */
  const restore = (x: number, y: number, z: number): Vec3 => [(x * c - y * s) * flip, x * s + y * c, z];
  return { input, restore, pxPerMeter };
}

/** @param lm image landmarks in pixels (z in the same unit) */
export function readWrist(lm: Point3[], wlm: Point3[], right: boolean) {
  const { input, restore, pxPerMeter } = normalise(lm, wlm, right);
  const out = load().pose.run(input);
  const metre = pxPerMeter / 10;
  const [ox, oy] = restore(out[7] * metre, out[8] * metre, 0);
  return {
    /** directions in raw image axes (x right, y down, z away): along the arm, and out of the back of the wrist */
    arm: restore(out[0], out[1], out[2]),
    dorsal: restore(out[3], out[4], out[5]),
    pxPerMeter: pxPerMeter * Math.exp(out[6]),
    /** where the arm's axis enters the wrist, pixels */
    x: lm[0].x + ox,
    y: lm[0].y + oy,
  };
}

/** How likely it is, 0..1, that a hand labelled this side really is. */
export function sideConfidence(lm: Point3[], wlm: Point3[], right: boolean) {
  return 1 / (1 + Math.exp(-load().side.run(normalise(lm, wlm, right).input)[0]));
}
