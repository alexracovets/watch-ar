'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef } from 'react';
import { StatusBadge } from '@/components/atoms/StatusBadge';
import { HudStats } from '@/components/molecules/HudStats';
import { useContainSize } from '@/hooks/use-contain-size';
import { cn } from '@/lib/utils';
import { useTryOnStore } from '@/store/tryon-store';
import { StartOverlay } from './StartOverlay';

// WebGL, the camera and MediaPipe only exist in the browser
const TryOnScene = dynamic(() => import('@/scene/TryOnScene'), { ssr: false });

/** The video with the 3D overlay, debug layer, HUD, status line and start screen. */
export function TryOnViewport() {
  const container = useRef<HTMLDivElement>(null);
  const debugCanvas = useRef<HTMLCanvasElement>(null);
  const frame = useTryOnStore((s) => s.frame);
  const mode = useTryOnStore((s) => s.mode);
  const status = useTryOnStore((s) => s.status);
  const fps = useTryOnStore((s) => s.fps);
  const trackedHand = useTryOnStore((s) => s.trackedHand);
  const size = useContainSize(container, frame.width, frame.height);

  // the debug layer is drawn in video pixels and scaled by CSS like the 3D canvas
  useEffect(() => {
    const c = debugCanvas.current;
    if (c) {
      c.width = frame.width;
      c.height = frame.height;
    }
  }, [frame]);

  return (
    <div ref={container} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden rounded-2xl bg-black">
      <div className="relative" style={size}>
        <TryOnScene className="absolute! inset-0" debugCanvasRef={debugCanvas} />
        <canvas ref={debugCanvas} className="pointer-events-none absolute inset-0 size-full" />
      </div>

      {mode && (
        <div className="absolute top-3 left-3">
          <HudStats fps={fps} trackedHand={trackedHand} />
        </div>
      )}
      <StatusBadge
        className={cn(
          'pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 transition-opacity duration-500',
          !status.visible && 'opacity-0',
        )}
      >
        {status.text}
      </StatusBadge>
      {!mode && <StartOverlay />}
    </div>
  );
}
