'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from './tracking-frame';

/** Hemisphere + key light, as bright as the scene, the key light on the side the arm is lit from. */
export function SceneLights({ tracking }: { tracking: TrackingFrame }) {
  const hemi = useRef<THREE.HemisphereLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);

  useFrame(() => {
    if (!hemi.current || !key.current) return;
    const k = tracking.lightK;
    hemi.current.intensity = 0.35 * k;
    key.current.intensity = 1.1 * k;
    const { watch, view } = useTryOnStore.getState();
    if (watch.autoLight) key.current.position.set(...tracking.light.direction(view.mirror));
  }, -1);

  return (
    <>
      <hemisphereLight ref={hemi} args={[0xffffff, 0x404050, 1.2]} />
      <directionalLight ref={key} position={[-0.4, 0.8, 1]} intensity={1.6} />
    </>
  );
}
