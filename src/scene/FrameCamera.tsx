'use client';

import { useLayoutEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * Camera whose picture plane (z = 0) is the video frame in pixels, origin at the centre, independent
 * of the canvas' CSS size. It stands one focal length away, like the real camera: a wrist drawn at
 * its size in pixels then gets the perspective it has in life, hardly any from afar, plenty close up.
 * `manual` stops R3F from refitting it on resize.
 */
export function FrameCamera({ width, height }: { width: number; height: number }) {
  const set = useThree((s) => s.set);
  const camera = useMemo(() => {
    const c = new THREE.PerspectiveCamera() as THREE.PerspectiveCamera & { manual?: boolean };
    c.manual = true;
    return c;
  }, []);

  useLayoutEffect(() => {
    const focal = focalLength(width, height);
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(height / 2 / focal));
    camera.aspect = width / height;
    camera.near = focal / 20;
    camera.far = focal * 4;
    camera.position.z = focal;
    camera.updateProjectionMatrix();
  }, [camera, width, height]);

  useLayoutEffect(() => set({ camera }), [camera, set]);
  return null;
}

/** In pixels. Browsers do not tell; webcams and phones show roughly 60° across the long side. */
export const focalLength = (width: number, height: number) => 0.9 * Math.max(width, height);
