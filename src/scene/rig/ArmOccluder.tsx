'use client';

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import type { TrackingFrame } from '../tracking-frame';
import { createOccluder } from './wrist-surfaces';

export function ArmOccluder({ tracking }: { tracking: TrackingFrame }) {
  const { geometry, material } = useMemo(() => createOccluder(), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(() => {
    material.uniforms.uB.value = tracking.thick;
    material.uniforms.uY0.value = -3.5 * tracking.along2local;
  });

  return <mesh geometry={geometry} material={material} renderOrder={0} frustumCulled={false} />;
}
