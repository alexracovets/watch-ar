import * as THREE from 'three';
import { ArmFitter } from '@/lib/vision/arm-fitter';
import { LightEstimator } from '@/lib/vision/light-estimator';

/**
 * Per-frame tracking output, written by <TrackingDriver> (useFrame priority -1) and read by
 * the scene parts in their own useFrame, so the hot path never goes through React state.
 */
export interface TrackingFrame {
  visible: boolean;
  /** wrist rig: X lateral, Y toward the fingers, Z out of the back of the wrist; units = wrist half-width */
  rigMatrix: THREE.Matrix4;
  /** wrist thickness ratio (ellipse minor / major) */
  thick: number;
  /** one hand length in rig units, to place things "along the arm" */
  along2local: number;
  /** crown toward the fingers on the left wrist, toward the elbow on the right (as worn) */
  flipCrown: boolean;
  /** light multiplier from the scene-lighting estimate (1 when matching is off) */
  lightK: number;
  fitter: ArmFitter;
  light: LightEstimator;
}

export function createTrackingFrame(): TrackingFrame {
  return {
    visible: false,
    rigMatrix: new THREE.Matrix4(),
    thick: 0.68,
    along2local: 1,
    flipCrown: false,
    lightK: 1,
    fitter: new ArmFitter(),
    light: new LightEstimator(),
  };
}
