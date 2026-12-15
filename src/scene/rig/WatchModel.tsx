'use client';

import { use, useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { WatchDef } from '@/lib/watches/catalog';
import { loadWatchModel } from '@/lib/watches/model-loader';
import { WatchRig } from '@/lib/watches/watch-rig';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from '../tracking-frame';
import { ContactShadow } from './ContactShadow';
import { useRoomReflections } from './use-room-reflections';
import { armGirth } from './wrist-surfaces';

const deg = THREE.MathUtils.degToRad;
const NO_TINT: [number, number, number] = [1, 1, 1];

/** The selected watch (suspends while its GLB loads) and its contact shadow, placed on the wrist. */
export function WatchModel({ def, tracking }: { def: WatchDef; tracking: TrackingFrame }) {
  const source = use(loadWatchModel(def));
  const envMap = useRoomReflections();
  const watch = useMemo(() => new WatchRig(def, source, envMap), [def, source, envMap]);
  useEffect(() => () => watch.dispose(), [watch]);
  // Build the programs and upload the textures now: the wrist is found later, and the picture would
  // freeze if it happened then.
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    watch.textures.forEach((texture) => gl.initTexture(texture));
    void tracking.layer.compile(gl, scene, camera);
  }, [watch, gl, scene, camera, tracking]);

  const shine = useTryOnStore((s) => s.watch.shine);
  const strapColor = useTryOnStore((s) => s.watch.strapColor);
  useEffect(() => watch.setShine(shine), [watch, shine]);
  useEffect(() => watch.setStrapColor(strapColor), [watch, strapColor]);

  // position along the arm, tilt and rotation apply to the watch and its shadow alike
  const placement = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = placement.current;
    if (!g) return;
    const w = useTryOnStore.getState().watch;
    g.visible = w.enabled;
    const y = -w.position * tracking.along2local;
    g.position.set(0, y, 0);
    g.rotation.set(deg(w.tilt), deg(w.rotation), 0, 'YXZ');
    watch.place({
      thick: tracking.thick,
      halfWidthMm: tracking.halfWidthMm,
      girth: armGirth(tracking.tracker.taper, y),
      snug: w.snug,
      size: w.size,
      flip: tracking.flipCrown,
    });
    watch.setEnvIntensity(tracking.lightK);
    watch.setTint(w.autoLight ? tracking.light.tint : NO_TINT);
  }, -1);

  return (
    <group ref={placement}>
      <primitive object={watch.group} />
      <ContactShadow tracking={tracking} footprint={() => ({ ...watch.footprint, centre: placement.current?.position.y ?? 0 })} />
    </group>
  );
}
