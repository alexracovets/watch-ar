'use client';

import { ColorField } from '@/components/molecules/ColorField';
import { SettingsCard } from '@/components/molecules/SettingsCard';
import { SwitchField } from '@/components/molecules/SwitchField';
import { WATCH_LOOK_CONTROLS } from '@/config/controls';
import { WATCHES } from '@/lib/watches/catalog';
import { useTryOnStore } from '@/store/tryon-store';
import { RangeFields } from './RangeFields';

export function WatchAppearanceSettings() {
  const watch = useTryOnStore((s) => s.watch);
  const setWatch = useTryOnStore((s) => s.setWatch);
  const canTint = WATCHES[watch.index].strapMats.length > 0;
  return (
    <SettingsCard title="Appearance">
      {canTint && (
        <ColorField
          label="Strap colour"
          value={watch.strapColor}
          onValueChange={(strapColor) => setWatch({ strapColor })}
          onReset={() => setWatch({ strapColor: WATCHES[watch.index].strapColor })}
        />
      )}
      <RangeFields controls={WATCH_LOOK_CONTROLS} values={watch} onChange={(k, v) => setWatch({ [k]: v })} />
      <SwitchField
        label="Match scene lighting"
        description="Dims and tints the watch to the room light"
        checked={watch.autoLight}
        onCheckedChange={(autoLight) => setWatch({ autoLight })}
      />
    </SettingsCard>
  );
}
