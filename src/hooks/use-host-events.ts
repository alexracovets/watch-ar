'use client';

import { useEffect } from 'react';
import { onHostProduct, tellHost } from '@/lib/host';
import { WATCHES } from '@/lib/watches/catalog';
import { useTryOnStore } from '@/store/tryon-store';

/** Keeps the shop page around the app informed, and follows its choice of product. */
export function useHostEvents() {
  useEffect(() => {
    let started = 0;
    const stopWatching = useTryOnStore.subscribe((now, before) => {
      const product = WATCHES[now.watch.index].id;
      if (now.watch.index !== before.watch.index) tellHost({ type: 'product', product });
      if (now.photos > before.photos) tellHost({ type: 'photo', product });
      if (now.session !== before.session && now.mode === 'camera') {
        started = performance.now();
        tellHost({ type: 'try-on', product });
      }
      if (started && now.trackedHand && now.mode === 'camera') {
        tellHost({ type: 'on-wrist', product, afterMs: Math.round(performance.now() - started) });
        started = 0;
      }
    });
    const stopListening = onHostProduct((id) => useTryOnStore.getState().selectProduct(id));
    tellHost({ type: 'ready' });
    return () => {
      stopWatching();
      stopListening();
    };
  }, []);
}
