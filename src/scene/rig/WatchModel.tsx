'use client';

import { use, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { WatchDef } from '@/lib/watches/catalog';
import { loadWatchModel } from '@/lib/watches/model-loader';
import { WatchRig } from '@/lib/watches/watch-rig';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from '../tracking-frame';
import { ContactShadow } from './ContactShadow';
import { useRoomEnvMap } from './use-env-map';

const deg = THREE.MathUtils.degToRad;

/** The selected watch (suspends while its GLB loads) and its contact shadow, placed on the wrist. */
export function WatchModel({ def, tracking }: { def: WatchDef; tracking: TrackingFrame }) {
  const source = use(loadWatchModel(def));
  const envMap = useRoomEnvMap();
  const watch = useMemo(() => new WatchRig(def, source, envMap), [def, source, envMap]);
  useEffect(() => () => watch.dispose(), [watch]);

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
    g.position.set(0, -w.position * tracking.along2local, 0);
    g.rotation.set(deg(w.tilt), deg(w.rotation), 0, 'YXZ');
    watch.place({ thick: tracking.thick, snug: w.snug, size: w.size, flip: tracking.flipCrown });
    watch.setEnvIntensity(tracking.lightK);
  });

  return (
    <group ref={placement}>
      <primitive object={watch.group} />
      <ContactShadow tracking={tracking} strapWidth={() => watch.strapWidth} />
    </group>
  );
}
