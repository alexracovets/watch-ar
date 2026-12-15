'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from './tracking-frame';

/** Hemisphere + key light, dimmed and tinted by the scene-lighting estimate. */
export function SceneLights({ tracking }: { tracking: TrackingFrame }) {
  const hemi = useRef<THREE.HemisphereLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);

  useFrame(() => {
    if (!hemi.current || !key.current) return;
    const k = tracking.lightK;
    hemi.current.intensity = 0.9 * k;
    key.current.intensity = 1.3 * k;
    if (useTryOnStore.getState().watch.autoLight) {
      const [r, g, b] = tracking.light.tint;
      hemi.current.color.setRGB(0.6 + 0.4 * r, 0.6 + 0.4 * g, 0.6 + 0.4 * b);
    }
  });

  return (
    <>
      <hemisphereLight ref={hemi} args={[0xffffff, 0x404050, 1.2]} />
      <directionalLight ref={key} position={[-0.4, 0.8, 1]} intensity={1.6} />
    </>
  );
}
