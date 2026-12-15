'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Size that a width × height picture gets in the element: the largest that fits inside (`contain`),
 * or the smallest that leaves nothing uncovered (`cover`).
 */
export function useFitSize(ref: RefObject<HTMLElement | null>, width: number, height: number, fit: 'contain' | 'cover') {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const scales = [el.clientWidth / width, el.clientHeight / height];
      const [k, round] = fit === 'cover' ? [Math.max(...scales), Math.ceil] : [Math.min(...scales), Math.floor];
      setSize({ width: round(width * k), height: round(height * k) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, width, height, fit]);
  return size;
}
