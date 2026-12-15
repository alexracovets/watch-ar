'use client';

import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from './tracking-frame';
import { createLayerMaterial } from './watch-layer';

/** how long the shutter of a phone or webcam is open indoors, seconds */
const SHUTTER_S = 1 / 80;
/** a smear shorter than this is the tracker's own unrest, frame pixels */
const UNREST = 2;
/** …and one longer than this, in wrist half-widths, would show more movement than the arm itself does */
const MAX_SMEAR = 0.12;

/** Everything worn on the wrist, drawn as a layer of its own and laid over the video. */
export function WatchOverlay({ tracking, children }: { tracking: TrackingFrame; children: ReactNode }) {
  const { layer } = tracking;
  const [scene, material, middle] = useMemo(
    () => [new THREE.Scene(), createLayerMaterial(layer), new THREE.Vector3()] as const,
    [layer],
  );
  useEffect(() => () => { material.dispose(); layer.dispose(); }, [material, layer]);

  const quad = useRef<THREE.Mesh>(null);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  // after the parts (priority -1) have moved, before the picture is drawn
  useFrame(({ gl, camera }) => {
    if (!quad.current) return;
    const { opacity, state } = tracking.tracker;
    quad.current.visible = opacity > 0 && state !== null;
    if (!state || opacity === 0) return;

    const { frame, watch } = useTryOnStore.getState();
    middle.set(0, -watch.position * tracking.along2local, 0).applyMatrix4(tracking.rigMatrix);
    const halfWidth = tracking.tracker.size.a * state.pxPerMeter;
    layer.render(gl, scene, camera as THREE.PerspectiveCamera, frame, {
      middle,
      halfWidth,
      sharpness: (size.width * dpr) / frame.width,
    });

    const { x, y, half } = layer.region;
    quad.current.position.set(x, y, 0);
    quad.current.scale.setScalar(2 * half);
    const u = material.uniforms;
    u.uShare.value = layer.share;
    u.uPixel.value = 1 / (2 * half);
    const smear = tracking.velocity.length() * SHUTTER_S;
    u.uSmear.value.copy(tracking.velocity).setLength(Math.min(Math.max(0, smear - UNREST), MAX_SMEAR * halfWidth) / (2 * half));
    u.uOpacity.value = opacity;
    u.uSeed.value = (u.uSeed.value + 17.31) % 1000;
  });

  return (
    <>
      {createPortal(children, scene)}
      <mesh ref={quad} material={material} visible={false} renderOrder={1} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  );
}
