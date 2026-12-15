'use client';

import { getFrameSource } from '@/lib/media/frame-source';
import { useTryOnStore } from '@/store/tryon-store';

/** The live camera (or demo canvas) as a full-frame plane behind everything. */
export function VideoBackground() {
  const mode = useTryOnStore((s) => s.mode);
  const mirror = useTryOnStore((s) => s.view.mirror);
  const { width, height } = useTryOnStore((s) => s.frame);
  const texture = mode ? getFrameSource().texture : null;

  return (
    <mesh position-z={-3000} scale={[mirror ? -width : width, height, 1]} renderOrder={-10} visible={!!texture}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={texture} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}
