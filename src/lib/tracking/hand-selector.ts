import { clamp, mean } from '@/lib/math/scalar';
import { dot, sub } from '@/lib/math/vec3';
import { palmNormal, toVec3 } from './palm-fit';
import type { HandPreference, HandResult, Point3, TrackedHand } from './types';

/** side evidence kept at most, in frames: how long wrong labels are outvoted */
const VOTE_CAP = 8;

export interface HandSearch {
  /** where the followed wrist should be, in normalised image coords */
  x: number;
  y: number;
  /** a hand within this many frame widths of it is the same hand */
  radius: number;
  /** also accept a hand farther away: the old one is lost */
  anywhere: boolean;
}

/**
 * Picks which detected hand to follow and remembers it. The landmarker labels every frame on its
 * own: with two hands in view the "best" one alternates, and near the frame edge a right hand is
 * briefly called left, which would turn the watch to the palm side. So once a hand is followed it
 * is recognised by where it is, and its side changes only when the labels keep disagreeing.
 */
export class HandSelector {
  /** > 0 right, < 0 left */
  private vote = 0;

  reset() {
    this.vote = 0;
  }

  /**
   * @param search where the followed hand should be, null when none is followed
   * @param aspect frame width / height
   */
  pick(result: HandResult | null, pref: HandPreference, search: HandSearch | null, aspect: number): TrackedHand | null {
    if (!result) return null;
    let best = -1;
    let bestRank = -Infinity;
    let same = false;
    result.landmarks.forEach((lm, i) => {
      const label = result.handedness[i][0];
      const distance = search ? Math.hypot(lm[0].x - search.x, (lm[0].y - search.y) / aspect) : Infinity;
      const near = search !== null && distance < search.radius;
      if (!near) {
        if (search && !search.anywhere) return;
        if (pref !== 'any' && (label.categoryName === 'Right') !== (pref === 'right')) return;
      }
      // the followed hand first, then the most confident one
      const rank = near ? 1 + 1 / (1 + distance) : label.score;
      if (rank > bestRank) {
        bestRank = rank;
        best = i;
        same = near;
      }
    });
    if (best < 0) return null;

    const { categoryName, score } = result.handedness[best][0];
    // a label at 50% says nothing
    const label = (categoryName === 'Right' ? 1 : -1) * (2 * score - 1);
    const signed = label + 0.7 * clamp(fingerCurl(result.worldLandmarks[best]) / 0.03, -1, 1);
    // a new hand starts with one frame's evidence, so a wrong first label is corrected quickly
    this.vote = same ? clamp(this.vote + signed, -VOTE_CAP, VOTE_CAP) : signed;
    return {
      lm: result.landmarks[best],
      wlm: result.worldLandmarks[best],
      // a chosen side is the user's word against the model's
      realRight: pref === 'any' ? this.vote > 0 : pref === 'right',
    };
  }
}

/**
 * How far the fingertips are from the plane of the palm, metres: + on the side a right hand closes
 * to. Fingers only bend toward the palm, so a fist shows which hand it is even when mislabelled.
 */
function fingerCurl(wlm: Point3[]) {
  const normal = palmNormal(wlm);
  return mean([5, 9, 13, 17].map((knuckle) => dot(sub(toVec3(wlm[knuckle + 3]), toVec3(wlm[knuckle])), normal)));
}
