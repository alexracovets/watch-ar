'use client';

import { useEffect, useState } from 'react';
import { WristIcon } from '@/components/atoms/WristIcon';
import { useTryOnStore } from '@/store/tryon-store';

/** how long the wrist may be missing before the user is asked for it */
const ASK_AFTER_MS = 1200;
/** and before being told how to help */
const HELP_AFTER_MS = 5000;

/** Asks for the wrist, over the live picture, while none is being followed. */
export function WristPrompt() {
  const missing = useTryOnStore((s) => (s.mode === 'camera' || s.mode === 'clip') && s.trackedHand === null);
  return missing ? <Prompt /> : null;
}

function Prompt() {
  const ready = useTryOnStore((s) => s.detectorReady);
  const [stage, setStage] = useState<'quiet' | 'ask' | 'help'>('quiet');
  useEffect(() => {
    const ask = setTimeout(() => setStage('ask'), ASK_AFTER_MS);
    const help = setTimeout(() => setStage('help'), HELP_AFTER_MS);
    return () => {
      clearTimeout(ask);
      clearTimeout(help);
    };
  }, []);
  if (stage === 'quiet') return null;
  return (
    <div
      role="status"
      className="pointer-events-none absolute inset-0 grid animate-in place-content-center justify-items-center gap-5 bg-black/35 px-8 text-center text-white duration-300 fade-in"
    >
      <p className="max-w-64 text-2xl leading-tight font-medium text-balance drop-shadow-md">
        {stage === 'help' && ready ? 'Show your whole hand for a moment, then move closer' : 'Put your wrist in the picture'}
      </p>
      <div className="size-36 overflow-hidden rounded-full border-4 border-white bg-black/30">
        <WristIcon className="size-full" />
      </div>
      {!ready && <p className="animate-pulse text-sm text-white/80">Preparing hand tracking…</p>}
    </div>
  );
}
