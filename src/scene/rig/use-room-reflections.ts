'use client';

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getFrameSource } from '@/lib/media/frame-source';
import { PANORAMA_HEIGHT, PANORAMA_WIDTH, RoomPanorama } from '@/lib/vision/room-panorama';
import { useTryOnStore } from '@/store/tryon-store';

/** how often the reflections are brought up to date with the camera picture, seconds */
const REFRESH_S = 1;

/** Reflections of the room in the camera picture, as an environment map for shiny materials. */
export function useRoomReflections() {
  const gl = useThree((s) => s.gl);
  const room = useMemo(() => {
    const panorama = new RoomPanorama();
    const image = new THREE.DataTexture(panorama.data, PANORAMA_WIDTH, PANORAMA_HEIGHT, THREE.RGBAFormat, THREE.FloatType);
    image.mapping = THREE.EquirectangularReflectionMapping;
    image.needsUpdate = true;
    const pmrem = new THREE.PMREMGenerator(gl);
    const target = pmrem.fromEquirectangular(image);
    const refresh = () => {
      image.needsUpdate = true;
      pmrem.fromEquirectangular(image, target);
    };
    const dispose = () => {
      image.dispose();
      pmrem.dispose();
      target.dispose(); // the memory belongs to the target; disposing only its texture would leak it
    };
    return { panorama, target, refresh, dispose };
  }, [gl]);
  useEffect(() => () => room.dispose(), [room]);

  const last = useRef(-Infinity);
  useFrame(({ clock }) => {
    const { mode, watch, view } = useTryOnStore.getState();
    if (!mode || !watch.autoLight || clock.elapsedTime - last.current < REFRESH_S) return;
    last.current = clock.elapsedTime;
    room.panorama.update(getFrameSource().pixels, view.mirror);
    room.refresh();
  });

  return room.target.texture;
}
