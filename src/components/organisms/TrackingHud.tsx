'use client';

import { useEffect } from 'react';
import { HudStats } from '@/components/molecules/HudStats';
import { useTryOnStore } from '@/store/tryon-store';

const HINT = 'Show your whole hand for a moment, then move closer';
const HINT_AFTER_MS = 4000;

/** Live tracking stats, and a hint when no hand is found for a while. On its own, so their updates never re-render the 3D canvas. */
export function TrackingHud() {
  const fps = useTryOnStore((s) => s.fps);
  const trackedHand = useTryOnStore((s) => s.trackedHand);
  const wristCm = useTryOnStore((s) => s.wristCm);

  const searching = useTryOnStore((s) => s.mode === 'camera' && s.trackedHand === null);
  useEffect(() => {
    if (!searching) return;
    const timer = setTimeout(() => useTryOnStore.getState().showStatus(HINT), HINT_AFTER_MS);
    return () => {
      clearTimeout(timer);
      const { status, hideStatus } = useTryOnStore.getState();
      if (status.text === HINT) hideStatus();
    };
  }, [searching]);

  return <HudStats fps={fps} trackedHand={trackedHand} wristCm={wristCm} />;
}
