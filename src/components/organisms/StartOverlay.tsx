'use client';

import { CameraIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWatchThumbnail } from '@/hooks/use-watch-thumbnail';
import { WATCHES } from '@/lib/watches/catalog';
import { useTryOnStore } from '@/store/tryon-store';
import { WatchCarousel } from './WatchCarousel';

/** First screen: the chosen watch, and the button that puts it on. */
export function StartOverlay() {
  const thumbnail = useWatchThumbnail(WATCHES[useTryOnStore((s) => s.watch.index)]);
  const { startCamera, startDemo } = useTryOnStore.getState();
  return (
    <div className="absolute inset-0 z-10 grid grid-rows-[1fr_auto] justify-items-center bg-radial-[at_50%_35%] from-neutral-700 to-neutral-950 pt-[env(safe-area-inset-top)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)] text-white">
      <div className="grid min-h-0 w-full place-items-center p-8">
        {thumbnail && (
          // eslint-disable-next-line @next/next/no-img-element -- runtime-rendered data URL
          <img
            src={thumbnail}
            alt=""
            className="max-h-full w-full max-w-80 animate-in object-contain drop-shadow-2xl duration-500 fade-in zoom-in-95"
          />
        )}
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
