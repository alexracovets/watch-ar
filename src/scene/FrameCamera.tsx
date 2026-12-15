'use client';

import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Orthographic camera whose frustum is the video frame in pixels (origin at the centre),
 * independent of the canvas' CSS size. `manual` stops R3F from refitting it on resize.
 */
export function FrameCamera({ width, height }: { width: number; height: number }) {
  const set = useThree((s) => s.set);
  const camera = useMemo(() => {
    const c = new THREE.OrthographicCamera(-640, 640, 360, -360, 1, 10000) as THREE.OrthographicCamera & { manual?: boolean };
    c.position.z = 4000;
    c.manual = true;
    return c;
  }, []);

  useLayoutEffect(() => {
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
  }, [camera, width, height]);

  useLayoutEffect(() => set({ camera }), [camera, set]);
  return null;
}
