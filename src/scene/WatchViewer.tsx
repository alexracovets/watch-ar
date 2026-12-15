'use client';

import { Suspense, use, useEffect, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { WatchDef } from '@/lib/watches/catalog';
import { loadWatchModel } from '@/lib/watches/model-loader';
import { WatchRig } from '@/lib/watches/watch-rig';
import { useRoomReflections } from './rig/use-room-reflections';
import { WATCH_EXPOSURE } from './exposure';

/** an average wrist, half-width in millimetres */
const HALF_WIDTH_MM = 31;

function Model({ def, strapColor }: { def: WatchDef; strapColor: string }) {
  const source = use(loadWatchModel(def));
  const envMap = useRoomReflections();
  const watch = useMemo(() => {
    const rig = new WatchRig(def, source, envMap);
    rig.place({ thick: def.innerDor / def.innerLat, halfWidthMm: HALF_WIDTH_MM, girth: 1, snug: 1, size: 1, flip: false });
    return rig;
  }, [def, source, envMap]);
  useEffect(() => () => watch.dispose(), [watch]);
  useEffect(() => watch.setStrapColor(strapColor), [watch, strapColor]);
  // 12 o'clock up, and the dial rather than the empty loop in the middle
  return (
    <group rotation={[0, 0, -Math.PI / 2]} position={[0, 0, -0.35]}>
      <primitive object={watch.group} />
    </group>
  );
}

/** Turn it with a finger; left alone, it turns by itself. */
function Controls() {
  const { camera, gl } = useThree();
  const controls = useMemo(() => {
    const c = new OrbitControls(camera, gl.domElement);
    Object.assign(c, { enablePan: false, enableDamping: true, autoRotate: true, autoRotateSpeed: 1.6, minDistance: 3.4, maxDistance: 8 });
    return c;
  }, [camera, gl]);
  useEffect(() => () => controls.dispose(), [controls]);
  useFrame(() => void controls.update());
  return null;
}

/** The watch by itself, to look at from all sides without a camera. */
export default function WatchViewer({ def, strapColor }: { def: WatchDef; strapColor: string }) {
  return (
    <Canvas dpr={[1, 2]} camera={{ fov: 32, position: [1.3, 1.5, 6] }} gl={{ antialias: true, toneMappingExposure: 1.5 * WATCH_EXPOSURE }}>
      <directionalLight position={[-0.4, 0.8, 1]} intensity={1.1} />
      <Suspense fallback={null}>
        <Model def={def} strapColor={strapColor} />
      </Suspense>
      <Controls />
    </Canvas>
  );
}
