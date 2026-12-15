'use client';

import { CameraIcon, SlidersHorizontalIcon, SwitchCameraIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useTryOnStore } from '@/store/tryon-store';
import { ControlPanel } from './ControlPanel';
import { WatchCarousel } from './WatchCarousel';

const ROUND = 'size-11 rounded-full border-0 bg-black/45 text-white backdrop-blur-md hover:bg-black/60 [&_svg]:size-5!';

/** Phone controls, laid over the full-screen camera picture. */
export function MobileControls() {
  const mode = useTryOnStore((s) => s.mode);
  const cameras = useTryOnStore((s) => s.cameras);
  const { snapshot, flipCamera } = useTryOnStore.getState();
  if (!mode) return null;
  return (
    <>
      <div className="absolute top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 grid gap-3">
        {/* not modal, so nothing dims the picture and a change shows on the wrist right away */}
        <Sheet modal={false}>
          <SheetTrigger asChild>
            <Button size="icon" className={ROUND} aria-label="Settings">
              <SlidersHorizontalIcon />
            </Button>
          </SheetTrigger>
          <SheetContent side="bottom" onOpenAutoFocus={(e) => e.preventDefault()} className="h-[50dvh]! gap-0 rounded-t-3xl">
            <SheetTitle className="p-4 pb-2">Settings</SheetTitle>
            <SheetDescription className="sr-only">Watch fit, appearance and tracking</SheetDescription>
            <div className="min-h-0 flex-1">
              <ControlPanel compact />
            </div>
          </SheetContent>
        </Sheet>
        {mode === 'camera' && cameras.length > 1 && (
          <Button size="icon" className={ROUND} aria-label="Switch camera" onClick={() => void flipCamera()}>
            <SwitchCameraIcon />
          </Button>
        )}
        <Button size="icon" className={ROUND} aria-label="Take a photo" onClick={snapshot}>
          <CameraIcon />
        </Button>
      </div>
      <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/60 to-transparent pt-12 pb-[calc(env(safe-area-inset-bottom)+1.25rem)]">
        <WatchCarousel />
      </div>
    </>
  );
}
