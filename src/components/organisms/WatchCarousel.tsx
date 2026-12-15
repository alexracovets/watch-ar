'use client';

import { RoundOption } from '@/components/molecules/RoundOption';
import { useWatchThumbnail } from '@/hooks/use-watch-thumbnail';
import { WATCHES, type WatchDef } from '@/lib/watches/catalog';
import { useTryOnStore } from '@/store/tryon-store';

function CarouselItem({ def, index }: { def: WatchDef; index: number }) {
  const thumbnail = useWatchThumbnail(def);
  const selected = useTryOnStore((s) => s.watch.index === index);
  const selectWatch = useTryOnStore((s) => s.selectWatch);
  return <RoundOption title={def.name} image={thumbnail} selected={selected} onSelect={() => selectWatch(index)} />;
}

/** The chosen watch's name over a row of round thumbnails. */
export function WatchCarousel() {
  const name = useTryOnStore((s) => WATCHES[s.watch.index].name);
  return (
    <div className="grid gap-3">
      <p className="text-center text-lg font-medium text-white drop-shadow-[0_1px_4px_rgb(0_0_0/0.7)]">{name}</p>
      <div className="flex snap-x justify-center-safe gap-5 overflow-x-auto px-6 py-3 [scrollbar-width:none]">
        {WATCHES.map((def, i) => (
          <CarouselItem key={def.id} def={def} index={i} />
        ))}
      </div>
    </div>
  );
}
