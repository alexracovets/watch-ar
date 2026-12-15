'use client';

import { useRef, type ReactNode } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import type { TrackingFrame } from '../tracking-frame';
import { ArmOccluder } from './ArmOccluder';

/** Group carrying the wrist frame from the tracker; everything worn on the wrist goes inside. */
export function WristRig({ tracking, children }: { tracking: TrackingFrame; children: ReactNode }) {
  const rig = useRef<THREE.Group>(null);

  useFrame(() => {
    const g = rig.current;
    if (!g) return;
    g.visible = tracking.tracker.opacity > 0;
    g.matrix.copy(tracking.rigMatrix);
    g.matrixWorldNeedsUpdate = true;
  }, -1);

  return (
    <group ref={rig} matrixAutoUpdate={false} visible={false}>
      <ArmOccluder tracking={tracking} />
      {children}
    </group>
  );
}
