'use client';

import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from '../tracking-frame';
import { createShadowBand } from './wrist-surfaces';

interface ContactShadowProps {
  tracking: TrackingFrame;
  /** strap width, case length and position along the arm, in rig units */
  footprint: () => { strap: number; case: number; centre: number };
}

export function ContactShadow({ tracking, footprint }: ContactShadowProps) {
  const { geometry, material } = useMemo(() => createShadowBand(), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);

  useFrame(() => {
    const u = material.uniforms;
    const size = footprint();
    u.uB.value = tracking.thick;
    u.uTaper.value = tracking.tracker.taper;
    u.uCentre.value = size.centre;
    u.uStrap.value = size.strap;
    u.uCase.value = size.case;
    u.uW.value = Math.max(size.strap, size.case) + 0.6;
    u.uStrength.value = useTryOnStore.getState().watch.shadow;
  });

  return <mesh geometry={geometry} material={material} renderOrder={1} frustumCulled={false} />;
}
