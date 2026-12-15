'use client';

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from '../tracking-frame';
import { createOccluder } from './wrist-surfaces';

export function ArmOccluder({ tracking }: { tracking: TrackingFrame }) {
  const { geometry, material } = useMemo(() => createOccluder(), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(() => {
    const u = material.uniforms;
    u.uB.value = tracking.thick;
    u.uTaper.value = tracking.tracker.taper;
    // stay under the strap even when it is set tighter than the skin
    u.uInset.value = Math.min(0.985, useTryOnStore.getState().watch.snug * 0.97);
    u.uY0.value = -3.5 * tracking.along2local;
  }, -1);

  return <mesh geometry={geometry} material={material} renderOrder={0} frustumCulled={false} />;
}
