'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { getFrameSource } from '@/lib/media/frame-source';
import { useTryOnStore } from '@/store/tryon-store';

/** The live camera (or demo canvas) as a full-frame plane behind everything. */
export function VideoBackground() {
  const background = useRef<THREE.MeshBasicMaterial>(null);
  const mode = useTryOnStore((s) => s.mode);
  const mirror = useTryOnStore((s) => s.view.mirror);
  const { width, height } = useTryOnStore((s) => s.frame);
  const scale: [number, number, number] = [mirror ? -width : width, height, 1];

  useFrame(() => {
    const material = background.current;
    const { texture } = getFrameSource(); // another one with every frame
    if (!material || material.map === texture) return;
    if (!material.map) material.needsUpdate = true;
    material.map = texture;
  });

  return (
    <group visible={mode !== null}>
      <mesh scale={scale} renderOrder={-10}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial ref={background} toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}
