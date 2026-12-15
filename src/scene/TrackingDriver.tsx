'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getFrameSource } from '@/lib/media/frame-source';
import { drawDebugOverlay } from '@/lib/tracking/debug-overlay';
import { HAND_LENGTH } from '@/lib/tracking/palm-fit';
import { halfWidthOf, likelyWristCm } from '@/lib/tracking/wrist-gauge';
import { wristAxes } from '@/lib/tracking/wrist-pose';
import { trackerOptions, typedWristCm, useTryOnStore } from '@/store/tryon-store';
import { focalLength } from './FrameCamera';
import type { TrackingFrame } from './tracking-frame';

interface TrackingDriverProps {
  tracking: TrackingFrame;
  /** mounted only while the debug view is on */
  debugCanvasRef: RefObject<HTMLCanvasElement | null>;
}

/**
 * The per-frame pipeline: new video frame → wrist tracker → rig transform, plus the lighting
 * estimate, debug overlay and HUD stats. Runs before the scene parts (priority -1).
 */
export function TrackingDriver({ tracking, debugCanvasRef }: TrackingDriverProps) {
  const loop = useRef({ frame: 0, fpsT: 0, fpsN: 0 });

  // another source may show another person
  const session = useTryOnStore((s) => s.session);
  useEffect(() => {
    tracking.tracker.reset();
    tracking.stats.reset();
  }, [session, tracking]);

  useFrame(() => {
    const store = useTryOnStore.getState();
    if (!store.mode) return;
    const { watch, tracking: cfg, view } = store;
    const { tracker, light, stats } = tracking;
    const source = getFrameSource();
    const now = performance.now();
    const L = loop.current;

    // 1) track
    const next = source.next(now, tracker.state === null);
    const { width, height, pixels } = source;
    if (next) {
      L.fpsN++;
      store.setFrameSize(width, height);
      tracker.update({ pixels, width, height, time: now }, next, trackerOptions(cfg));
      stats.add(tracker);
      if (watch.autoLight && ++L.frame % 4 === 0) {
        const { state, size } = tracker;
        light.update(
          pixels,
          state && {
            ...state,
            halfWidth: size.a * state.pxPerMeter,
            reach: HAND_LENGTH * state.pxPerMeter,
          },
        );
      }
    }
    tracking.lightK = watch.autoLight ? light.intensity : 1;

    // 2) pose → rig
    const { state, size } = tracker;
    const typedCm = typedWristCm(cfg);
    const wristCm = typedCm ?? likelyWristCm(size);
    if (state) {
      const r = size.a * state.pxPerMeter; // one rig unit in pixels
      const { axisLat, axisArm, axisDorsal } = wristAxes(state, view.mirror);
      const x = (view.mirror ? -1 : 1) * (state.x - width / 2);
      const y = height / 2 - state.y;
      // the pose is as seen along the line of sight, which is oblique away from the picture's centre
      const sight = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 0, 1),
        new THREE.Vector3(-x, -y, focalLength(width, height)).normalize(),
      );
      const [lat, arm, dorsal] = [axisLat, axisArm, axisDorsal].map((axis) =>
        new THREE.Vector3(...axis).applyQuaternion(sight).multiplyScalar(r),
      );
      tracking.rigMatrix.makeBasis(lat, arm, dorsal).setPosition(x, y, 0);
      tracking.thick = size.b / size.a;
      tracking.halfWidthMm = halfWidthOf(wristCm * 10, tracking.thick);
      tracking.along2local = HAND_LENGTH / size.a;
      tracking.flipCrown = tracker.side === 'right';
    }

    // 3) debug overlay
    const ctx = debugCanvasRef.current?.getContext('2d');
    if (ctx) drawDebugOverlay(ctx, tracker, { width, height, mirror: view.mirror, caption: stats.summary });

    // 4) HUD stats: only push to React when something changed
    if (tracker.side !== store.trackedHand) store.setFrameStats({ trackedHand: tracker.side });
    if (now - L.fpsT > 500) {
      const settled = typedCm !== null || tracker.gauge.confidence === 1;
      store.setFrameStats({
        fps: Math.round((L.fpsN * 1000) / (now - L.fpsT)),
        wristCm: settled ? Math.round(wristCm * 10) / 10 : null,
      });
      L.fpsT = now;
      L.fpsN = 0;
    }
  }, -1);

  return null;
}
