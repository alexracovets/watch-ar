'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

/** Largest width × height with the given aspect ratio that fits inside the element ("contain"). */
export function useContainSize(ref: RefObject<HTMLElement | null>, width: number, height: number) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const k = Math.min(el.clientWidth / width, el.clientHeight / height);
      setSize({ width: Math.floor(width * k), height: Math.floor(height * k) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, width, height]);
  return size;
}
