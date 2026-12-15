'use client';

import { useSyncExternalStore } from 'react';

/** Does the media query match? False while rendering on the server. */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => matchMedia(query).matches,
    () => false,
  );
}

/** Wide enough for the settings panel beside the picture; the same as Tailwind's `lg`. */
export const useIsWide = () => useMediaQuery('(min-width: 64rem)');
