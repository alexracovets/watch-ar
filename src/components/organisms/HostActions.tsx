'use client';

import { ShoppingBagIcon, XIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { tellHost } from '@/lib/host';
import { WATCHES } from '@/lib/watches/catalog';
import { useTryOnStore } from '@/store/tryon-store';

/** Inside a shop's page: back to it, with or without the watch. */
export function HostActions() {
  const host = useTryOnStore((s) => s.host);
  const product = useTryOnStore((s) => WATCHES[s.watch.index].id);
  if (!host) return null;
  return (
    <div className="absolute top-[calc(env(safe-area-inset-top)+0.75rem)] left-3 z-20 flex items-center gap-2">
      <Button
        size="icon"
        aria-label="Close"
        onClick={() => tellHost({ type: 'close' })}
        className="size-11 rounded-full border-0 bg-black/45 text-white backdrop-blur-md hover:bg-black/60 [&_svg]:size-5!"
      >
        <XIcon />
      </Button>
      {host.buyLabel && (
        <Button onClick={() => tellHost({ type: 'buy', product })} className="h-11 rounded-full bg-white px-5 text-black hover:bg-white/90">
          <ShoppingBagIcon data-icon="inline-start" /> {host.buyLabel}
        </Button>
      )}
    </div>
  );
}
