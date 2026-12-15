'use client';

import { useEffect } from 'react';
import { getFrameSource } from '@/lib/media/frame-source';
import { useTryOnStore } from '@/store/tryon-store';

/** Scripted-demo URL params, e.g. `?demo&watch=1&turn=180&debug` or `?watch=off`. */
export function useUrlShortcuts() {
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const s = useTryOnStore.getState();
    if (q.has('demo')) s.startDemo();
    const watch = q.get('watch');
    if (watch === 'off') s.setWatch({ enabled: false });
    else if (watch !== null) s.selectWatch(Number(watch) || 0);
    if (q.has('turn')) getFrameSource().demo.manualTurn = (Number(q.get('turn')) * Math.PI) / 180;
    if (q.has('debug')) s.setView({ debug: true });
  }, []);
}
