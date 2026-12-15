'use client';

import { useEffect, useState } from 'react';
import type { WatchDef } from '@/lib/watches/catalog';
import { watchThumbnail } from '@/lib/watches/thumbnail';

/** Face-on render of the watch as a data URL; null while rendering. */
export function useWatchThumbnail(def: WatchDef) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    watchThumbnail(def)
      .then((url) => alive && setSrc(url))
      .catch(console.error);
    return () => {
      alive = false;
    };
  }, [def]);
  return src;
}
