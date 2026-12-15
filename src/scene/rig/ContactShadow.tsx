'use client';

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from '../tracking-frame';
import { createShadowBand } from './wrist-surfaces';

interface ContactShadowProps {
  tracking: TrackingFrame;
  /** strap width along the arm, in rig units */
  strapWidth: () => number;
}

export function ContactShadow({ tracking, strapWidth }: ContactShadowProps) {
  const { geometry, material } = useMemo(() => createShadowBand(), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(() => {
    const u = material.uniforms;
    const w = strapWidth();
    u.uB.value = tracking.thick;
    u.uStrap.value = w;
    u.uW.value = w + 0.6;
    u.uStrength.value = useTryOnStore.getState().watch.shadow;
  });

  return <mesh geometry={geometry} material={material} renderOrder={1} frustumCulled={false} />;
}
