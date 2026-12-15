import { apply, type Similarity } from '@/lib/math/similarity';
import type { HandResult } from './types';

/** Hands found in an earlier frame, moved along with the image: where they are in the current one. */
export function carryHands(result: HandResult, motion: Similarity, width: number, height: number): HandResult {
  const { a, b } = motion;
  const zoom = Math.hypot(a, b);
  return {
    ...result,
    landmarks: result.landmarks.map((hand) =>
      hand.map((p) => {
        const [x, y] = apply(motion, p.x * width, p.y * height);
        return { x: x / width, y: y / height, z: p.z * zoom };
      }),
    ),
    // metric, so they only rotate
    worldLandmarks: result.worldLandmarks.map((hand) =>
      hand.map((p) => ({ x: (a * p.x - b * p.y) / zoom, y: (b * p.x + a * p.y) / zoom, z: p.z })),
    ),
  };
}
