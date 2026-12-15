'use client';

import dynamic from 'next/dynamic';
import { CameraIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WATCHES } from '@/lib/watches/catalog';
import { useTryOnStore } from '@/store/tryon-store';
import { WatchCarousel } from './WatchCarousel';

const WatchViewer = dynamic(() => import('@/scene/WatchViewer'), { ssr: false });

/** First screen: the chosen watch in 3D, and the button that puts it on. */
export function StartOverlay() {
  const def = WATCHES[useTryOnStore((s) => s.watch.index)];
  const strapColor = useTryOnStore((s) => s.watch.strapColor);
  const { startCamera, startDemo } = useTryOnStore.getState();
  return (
    <div className="absolute inset-0 z-10 grid grid-rows-[1fr_auto] justify-items-center bg-radial-[at_50%_35%] from-neutral-700 to-neutral-950 pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-white">
      <div className="relative size-full min-h-0 cursor-grab touch-none active:cursor-grabbing">
        <WatchViewer def={def} strapColor={strapColor} />
      </div>
      <div className="grid w-full justify-items-center gap-5">
        <div className="w-full">
          <WatchCarousel />
        </div>
        <Button
          size="lg"
          onClick={() => void startCamera()}
          className="h-13 rounded-full bg-white px-8 text-base text-black hover:bg-white/90 [&_svg]:size-5!"
        >
          <CameraIcon data-icon="inline-start" /> Try it on
        </Button>
        <p className="px-8 text-center text-xs text-balance text-white/60">
          The picture never leaves your device.{' '}
          <button type="button" className="underline underline-offset-2" onClick={() => startDemo()}>
            Demo without camera
          </button>
        </p>
      </div>
    </div>
  );
}
