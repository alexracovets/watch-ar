'use client';

import { useEffect } from 'react';
import { getFrameSource } from '@/lib/media/frame-source';
import { useTryOnStore } from '@/store/tryon-store';

/**
 * URL params. For links and shop pages: `?product=diver&mode=ar`, with `embed=Add to bag` inside a
 * frame. For scripted demos: `?demo&watch=1&turn=180&debug` or `?watch=off`.
 */
export function useUrlShortcuts() {
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const s = useTryOnStore.getState();
    const product = q.get('product');
    if (product) s.selectProduct(product);
    if (q.has('embed') && window.parent !== window) s.setHost({ buyLabel: q.get('embed') || null });
    if (q.has('demo')) s.startDemo();
    else if (q.get('mode') === 'ar') void s.startCamera();
    const watch = q.get('watch');
    if (watch === 'off') s.setWatch({ enabled: false });
    else if (watch !== null) s.selectWatch(Number(watch) || 0);
    if (q.has('turn')) getFrameSource().demo.manualTurn = (Number(q.get('turn')) * Math.PI) / 180;
    if (q.has('debug')) s.setView({ debug: true });
  }, []);
}
