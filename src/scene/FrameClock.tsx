'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { getFrameSource } from '@/lib/media/frame-source';
import { useTryOnStore } from '@/store/tryon-store';

/**
 * Renders the scene once per video frame instead of once per screen refresh (the canvas is in
 * `demand` mode): between two camera frames nothing moves, so drawing again would only cost battery.
 */
export function FrameClock() {
  const invalidate = useThree((s) => s.invalidate);
  const session = useTryOnStore((s) => s.session);

  useEffect(() => getFrameSource().onFrame(() => invalidate()), [session, invalidate]);
  // settings are read while rendering, so a change has to show even if the video stands still
  useEffect(() => useTryOnStore.subscribe(() => invalidate()), [invalidate]);

  return null;
}
