/** A landmark as MediaPipe reports it: normalised image coords, or metres for world landmarks. */
export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** The subset of MediaPipe's HandLandmarkerResult the app reads; the demo hand produces the same shape. */
export interface HandResult {
  landmarks: Point3[][];
  worldLandmarks: Point3[][];
  handedness: { categoryName: string; score: number }[][];
}

export type HandPreference = 'any' | 'left' | 'right';

export interface TrackedHand {
  lm: Point3[];
  wlm: Point3[];
  /** true when this is the user's real right hand */
  realRight: boolean;
  /** this frame's label says otherwise: the landmarks are then fitted to a mirrored hand, and wrong */
  mislabelled: boolean;
}
