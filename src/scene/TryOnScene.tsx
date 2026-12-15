'use client';

import { useState, type RefObject } from 'react';
import { Canvas } from '@react-three/fiber';
import { useTryOnStore } from '@/store/tryon-store';
import { CaptureBridge } from './CaptureBridge';
import { FrameCamera } from './FrameCamera';
import { FrameClock } from './FrameClock';
import { SceneLights } from './SceneLights';
import { TrackingDriver } from './TrackingDriver';
import { VideoBackground } from './VideoBackground';
import { WatchSlot } from './WatchSlot';
import { WristRig } from './rig/WristRig';
import { createTrackingFrame } from './tracking-frame';

/** Keeps white dials from clipping; the video is not tone-mapped, so only the watch is affected. */
const WATCH_EXPOSURE = 0.6;

interface TryOnSceneProps {
  className?: string;
  debugCanvasRef: RefObject<HTMLCanvasElement | null>;
}

/**
 * The AR scene: orthographic camera in video pixels, the video as background, and the wrist
 * rig (depth-only arm occluder + watch) driven by hand tracking.
 */
export default function TryOnScene({ className, debugCanvasRef }: TryOnSceneProps) {
  const { width, height } = useTryOnStore((s) => s.frame);
  const [tracking] = useState(createTrackingFrame);

  return (
    <Canvas className={className} frameloop="demand" dpr={[1, 2]} gl={{ antialias: true, toneMappingExposure: WATCH_EXPOSURE }}>
      <FrameCamera width={width} height={height} />
      <SceneLights tracking={tracking} />
      <VideoBackground tracking={tracking} />
      <WristRig tracking={tracking}>
        <WatchSlot tracking={tracking} />
      </WristRig>
      <TrackingDriver tracking={tracking} debugCanvasRef={debugCanvasRef} />
      <FrameClock />
      <CaptureBridge />
    </Canvas>
  );
}
