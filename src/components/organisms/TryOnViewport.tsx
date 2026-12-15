'use client';

import dynamic from 'next/dynamic';
import { useRef } from 'react';
import { StatusBadge } from '@/components/atoms/StatusBadge';
import { useContainSize } from '@/hooks/use-contain-size';
import { cn } from '@/lib/utils';
import { useTryOnStore } from '@/store/tryon-store';
import { StartOverlay } from './StartOverlay';
import { TrackingHud } from './TrackingHud';

// WebGL, the camera and MediaPipe only exist in the browser
const TryOnScene = dynamic(() => import('@/scene/TryOnScene'), { ssr: false });

/** The video with the 3D overlay, debug layer, HUD, status line and start screen. */
export function TryOnViewport() {
  const container = useRef<HTMLDivElement>(null);
  const debugCanvas = useRef<HTMLCanvasElement>(null);
  const frame = useTryOnStore((s) => s.frame);
  const mode = useTryOnStore((s) => s.mode);
  const status = useTryOnStore((s) => s.status);
  const debug = useTryOnStore((s) => s.view.debug);
  const size = useContainSize(container, frame.width, frame.height);

  return (
    <div ref={container} className="relative grid min-h-0 flex-1 place-items-center overflow-hidden rounded-2xl bg-black">
      <div className="relative" style={size}>
        <TryOnScene className="absolute! inset-0" debugCanvasRef={debugCanvas} />
        {/* drawn in video pixels and scaled by CSS like the 3D canvas */}
        {debug && (
          <canvas
            ref={debugCanvas}
            width={frame.width}
            height={frame.height}
            className="pointer-events-none absolute inset-0 size-full"
          />
        )}
      </div>

      {mode && (
        <div className="absolute top-3 left-3">
          <TrackingHud />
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
