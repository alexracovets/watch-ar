'use client';

import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import { getFrameSource } from '@/lib/media/frame-source';
import { dot, sub } from '@/lib/math/vec3';
import { drawDebugOverlay } from '@/lib/vision/debug-overlay';
import { LandmarkSmoother } from '@/lib/tracking/landmark-smoother';
import { pickHand } from '@/lib/tracking/pick-hand';
import { solveWristPose } from '@/lib/tracking/wrist-pose';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from './tracking-frame';

/** how long the rig stays visible after the hand was last seen */
const LOST_AFTER_MS = 250;

interface TrackingDriverProps {
  tracking: TrackingFrame;
  debugCanvasRef: RefObject<HTMLCanvasElement | null>;
}

/**
 * The per-frame pipeline: detect → smooth → wrist pose → arm fit → rig transform, plus the
 * lighting estimate, debug overlay and HUD stats. Runs before the scene parts (priority -1).
 */
export function TrackingDriver({ tracking, debugCanvasRef }: TrackingDriverProps) {
  const smoother = useMemo(() => new LandmarkSmoother(), []);
  const loop = useRef({ frame: 0, lastSeen: 0, fpsT: 0, fpsN: 0, key: '', debugDrawn: false });

  // stale tracking state is meaningless once the source or the mirroring changes
  const mode = useTryOnStore((s) => s.mode);
  const mirror = useTryOnStore((s) => s.view.mirror);
  useEffect(() => {
    smoother.reset();
    tracking.fitter.reset();
  }, [mode, mirror, smoother, tracking]);

  useFrame(() => {
    const store = useTryOnStore.getState();
    if (!store.mode) return;
    const { watch, tracking: cfg, view } = store;
    const source = getFrameSource();
    const now = performance.now();
    const L = loop.current;
    const frame = ++L.frame;
    const W = source.width;
    const H = source.height;

    // 1) detect + lighting
    const result = source.detect(now);
    if (watch.autoLight && frame % 6 === 0) tracking.light.sample(source.image);
    tracking.lightK = watch.autoLight ? tracking.light.intensity : 1;

    // 2) pose → rig
    const debugCtx = debugCanvasRef.current?.getContext('2d') ?? null;
    const hand = pickHand(result, cfg.hand);
    if (hand) {
      smoother.configure(cfg.smoothing, cfg.responsiveness);
      const f = smoother.apply(hand.lm, hand.wlm, now);
      const pose = solveWristPose({ ...f, realRight: hand.realRight }, W, H, view.mirror, cfg.swapSide);

      const thick = cfg.thickness;
      const halfW0 = (cfg.wristWidthCm / 200) * pose.pxPerMeter; // wrist half-width in px
      const fitter = tracking.fitter;
      if (cfg.autoFit && frame % 2 === 0) {
        fitter.measure({ source: source.image, pose, halfW: halfW0, thick, mirror: view.mirror, frameW: W, frameH: H, along: watch.position });
      }
      const halfW = halfW0 * (cfg.autoFit ? fitter.scale : 1);
      let o = pose.pos(0, halfW * thick * 2);
      if (cfg.autoFit && fitter.ok) {
        // centre on the measured arm silhouette instead of the landmark line
        const w0 = pose.pToDisp(pose.P(0));
        o = [w0[0] + fitter.offX, w0[1] + fitter.offY, o[2]];
      }
      const X = pose.axisLat, Y = pose.axisArm, Z = pose.axisDorsal;
      tracking.rigMatrix.set(
        X[0] * halfW, Y[0] * halfW, Z[0] * halfW, o[0],
        X[1] * halfW, Y[1] * halfW, Z[1] * halfW, o[1],
        X[2] * halfW, Y[2] * halfW, Z[2] * halfW, o[2],
        0, 0, 0, 1,
      );
      tracking.thick = thick;
      tracking.along2local = pose.handLenPx / halfW;
      const thumb = sub(pose.pToDisp(pose.P(5)), pose.pToDisp(pose.P(17)));
      tracking.flipCrown = dot(thumb, X) >= 0;
      L.lastSeen = now;

      if (view.debug && debugCtx) {
        drawDebugOverlay(debugCtx, { lm: f.lm, pose, scanlines: fitter.lines, width: W, height: H, mirror: view.mirror });
        L.debugDrawn = true;
      }
    }

    tracking.visible = now - L.lastSeen < LOST_AFTER_MS;
    if (!tracking.visible) smoother.reset();
    if (L.debugDrawn && (!view.debug || !tracking.visible)) {
      debugCtx?.clearRect(0, 0, W, H);
      L.debugDrawn = false;
    }

    // 3) HUD stats: only push to React when something changed
    const trackedHand = !tracking.visible ? null : hand ? (hand.realRight ? 'right' : 'left') : store.trackedHand;
    if (trackedHand !== store.trackedHand) store.setFrameStats({ trackedHand });
    L.fpsN++;
    if (now - L.fpsT > 500) {
      store.setFrameStats({ fps: Math.round((L.fpsN * 1000) / (now - L.fpsT)) });
      L.fpsT = now;
      L.fpsN = 0;
    }
  }, -1);

  return null;
}
