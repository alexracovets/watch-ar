'use client';

import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import type * as THREE from 'three';
import { getFrameSource } from '@/lib/media/frame-source';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from './tracking-frame';

/**
 * The live camera (or demo canvas) as a full-frame plane behind everything. While the watch fades,
 * the same picture is also laid over it: that fades the whole watch as one, without making its
 * materials see-through.
 */
export function VideoBackground({ tracking }: { tracking: TrackingFrame }) {
  const background = useRef<THREE.MeshBasicMaterial>(null);
  const veil = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>(null);
  const mode = useTryOnStore((s) => s.mode);
  const mirror = useTryOnStore((s) => s.view.mirror);
  const { width, height } = useTryOnStore((s) => s.frame);
  const scale: [number, number, number] = [mirror ? -width : width, height, 1];

  useFrame(() => {
    if (!background.current || !veil.current) return;
    const { material } = veil.current;
    // the texture is replaced when the frame size changes
    const { texture } = getFrameSource();
    for (const m of [background.current, material]) {
      if (m.map === texture) continue;
      if (!m.map) m.needsUpdate = true;
      m.map = texture;
    }
    const { opacity } = tracking.tracker;
    material.opacity = 1 - opacity;
    veil.current.visible = opacity > 0 && opacity < 1;
  });

  return (
    <group visible={mode !== null}>
      <mesh scale={scale} renderOrder={-10}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial ref={background} toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
      <mesh ref={veil} scale={scale} renderOrder={10} visible={false}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial toneMapped={false} transparent depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}
