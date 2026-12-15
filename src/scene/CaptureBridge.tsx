'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { useTryOnStore } from '@/store/tryon-store';

/** Lets the UI take a snapshot: re-renders the frame and reads it back before it is cleared. */
export function CaptureBridge() {
  const { gl, scene, camera } = useThree();
  const registerCapture = useTryOnStore((s) => s.registerCapture);

  useEffect(() => {
    registerCapture(() => {
      gl.render(scene, camera);
      return gl.domElement.toDataURL('image/png');
    });
    return () => registerCapture(null);
  }, [gl, scene, camera, registerCapture]);

  return null;
}
