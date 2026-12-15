'use client';

import { HudStats } from '@/components/molecules/HudStats';
import { useTryOnStore } from '@/store/tryon-store';

/** Live tracking stats. On its own, so their updates never re-render the 3D canvas. */
export function TrackingHud() {
  const fps = useTryOnStore((s) => s.fps);
  const trackedHand = useTryOnStore((s) => s.trackedHand);
  const wristCm = useTryOnStore((s) => s.wristCm);
  return <HudStats fps={fps} trackedHand={trackedHand} wristCm={wristCm} />;
}
