'use client';

import { SettingsCard } from '@/components/molecules/SettingsCard';
import { WATCH_FIT_CONTROLS } from '@/config/controls';
import { useTryOnStore } from '@/store/tryon-store';
import { RangeFields } from './RangeFields';

export function WatchFitSettings() {
  const watch = useTryOnStore((s) => s.watch);
  const setWatch = useTryOnStore((s) => s.setWatch);
  return (
    <SettingsCard title="Fit" description="Double-click a slider to reset it">
      <RangeFields controls={WATCH_FIT_CONTROLS} values={watch} onChange={(k, v) => setWatch({ [k]: v })} />
    </SettingsCard>
  );
}
