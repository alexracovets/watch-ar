'use client';

import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** Studio-like reflections, generated locally (no HDR download). */
export function useRoomEnvMap() {
  const gl = useThree((s) => s.gl);
  const target = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const t = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    return t;
  }, [gl]);
  // the memory belongs to the render target; disposing only its texture would leak it
  useEffect(() => () => target.dispose(), [target]);
  return target.texture;
}
