import type { HandPreference, HandResult, TrackedHand } from './types';

// The Tasks-API handedness label is literal on raw (un-mirrored) frames:
// "Right" is the user's right hand.
export function pickHand(result: HandResult | null, pref: HandPreference): TrackedHand | null {
  if (!result?.landmarks?.length) return null;
  let best: TrackedHand | null = null;
  for (let i = 0; i < result.landmarks.length; i++) {
    const h = result.handedness[i][0];
    const realRight = h.categoryName === 'Right';
    if (pref === 'left' && realRight) continue;
    if (pref === 'right' && !realRight) continue;
    if (!best || h.score > best.score) {
      best = { lm: result.landmarks[i], wlm: result.worldLandmarks[i], realRight, score: h.score };
    }
  }
  return best;
}
