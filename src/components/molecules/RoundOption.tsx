'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

export interface RoundOptionProps {
  title: string;
  image: string | null;
  selected: boolean;
  onSelect: () => void;
}

/** Catalogue item as a round thumbnail, for choosing with the thumb over the camera picture. */
export function RoundOption({ title, image, selected, onSelect }: RoundOptionProps) {
  return (
    <button
      type="button"
      aria-label={title}
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'size-16 shrink-0 snap-center rounded-full bg-white p-1.5 shadow-lg outline-offset-3 transition-[scale,outline-color] duration-200 focus-visible:outline-2',
        selected ? 'scale-110 outline-3 outline-white' : 'outline-transparent active:scale-95',
      )}
    >
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- runtime-rendered data URL
        <img src={image} alt="" className="size-full rounded-full object-contain" />
      ) : (
        <Skeleton className="size-full rounded-full" />
      )}
    </button>
  );
}
