'use client';

import { OptionCard } from '@/components/molecules/OptionCard';
import { SettingsCard } from '@/components/molecules/SettingsCard';
import { ToggleSwitch } from '@/components/atoms/ToggleSwitch';
import { useWatchThumbnail } from '@/hooks/use-watch-thumbnail';
import { WATCHES, type WatchDef } from '@/lib/watches/catalog';
import { useTryOnStore } from '@/store/tryon-store';

function WatchOption({ def, index }: { def: WatchDef; index: number }) {
  const thumbnail = useWatchThumbnail(def);
  const selected = useTryOnStore((s) => s.watch.index === index);
  const selectWatch = useTryOnStore((s) => s.selectWatch);
  return <OptionCard title={def.name} image={thumbnail} selected={selected} onSelect={() => selectWatch(index)} />;
}

/** Watch models to choose from, with the show/hide switch. */
export function WatchCatalog() {
  const enabled = useTryOnStore((s) => s.watch.enabled);
  const setWatch = useTryOnStore((s) => s.setWatch);
  return (
    <SettingsCard
      title="Watch"
      description="Pick a model to wear"
      action={<ToggleSwitch checked={enabled} onCheckedChange={(v) => setWatch({ enabled: v })} aria-label="Show watch" />}
    >
      <div className="grid grid-cols-3 gap-2">
        {WATCHES.map((def, i) => (
          <WatchOption key={def.id} def={def} index={i} />
        ))}
      </div>
    </SettingsCard>
  );
}
