import * as THREE from 'three';
import { TrackStats } from '@/lib/tracking/track-stats';
import { WristTracker } from '@/lib/tracking/wrist-tracker';
import { LightEstimator } from '@/lib/vision/light-estimator';
import { trackerOptions, useTryOnStore } from '@/store/tryon-store';

/**
 * Per-frame tracking output, written by <TrackingDriver> (useFrame priority -1) and read by
 * the scene parts in their own useFrame, so the hot path never goes through React state.
 */
export interface TrackingFrame {
  /** wrist rig: X lateral, Y toward the fingers, Z out of the back of the wrist; units = wrist half-width */
  rigMatrix: THREE.Matrix4;
  /** wrist thickness ratio (ellipse minor / major) */
  thick: number;
  /** real half-width of the wrist: one rig unit in millimetres */
  halfWidthMm: number;
  /** one hand length in rig units, to place things "along the arm" */
  along2local: number;
  /** crown toward the fingers on the left wrist, toward the elbow on the right (as worn) */
  flipCrown: boolean;
  /** light multiplier from the scene-lighting estimate (1 when matching is off) */
  lightK: number;
  tracker: WristTracker;
  light: LightEstimator;
  stats: TrackStats;
}

export function createTrackingFrame(): TrackingFrame {
  return {
    rigMatrix: new THREE.Matrix4(),
    thick: 1,
    halfWidthMm: 1,
    along2local: 1,
    flipCrown: false,
    lightK: 1,
    tracker: new WristTracker(trackerOptions(useTryOnStore.getState().tracking)),
    light: new LightEstimator(),
    stats: new TrackStats(),
  };
}
