'use client';

import { SelectField, type SelectOption } from '@/components/molecules/SelectField';
import { SettingsCard } from '@/components/molecules/SettingsCard';
import { ShortcutLegend } from '@/components/molecules/ShortcutLegend';
import { SwitchField } from '@/components/molecules/SwitchField';
import { TRACKING_CONTROLS, WRIST_CONTROLS } from '@/config/controls';
import type { HandPreference } from '@/lib/tracking/types';
import { typedWristCm, useTryOnStore } from '@/store/tryon-store';
import { RangeFields } from './RangeFields';

const HAND_OPTIONS: SelectOption<HandPreference>[] = [
  { value: 'any', label: 'Any (most confident)' },
  { value: 'left', label: 'Left hand' },
  { value: 'right', label: 'Right hand' },
];

const SHORTCUTS = [
  { keys: ['S'], action: 'Save a snapshot' },
  { keys: ['L'], action: 'Show landmarks' },
  { keys: ['1–9'], action: 'Pick a watch' },
  { keys: ['Tab'], action: 'Next panel tab' },
];

export function TrackingSettings({ shortcuts = true }: { shortcuts?: boolean }) {
  const tracking = useTryOnStore((s) => s.tracking);
  const setTracking = useTryOnStore((s) => s.setTracking);
  return (
    <>
      <SettingsCard title="Tracking" description="How the hand is followed and the wrist measured">
        <RangeFields controls={TRACKING_CONTROLS} values={tracking} onChange={(k, v) => setTracking({ [k]: v })} />
        <SelectField
          label="Hand to track"
          value={tracking.hand}
          options={HAND_OPTIONS}
          onValueChange={(hand) => setTracking({ hand })}
        />
        <SwitchField
          label="Auto-fit to my arm"
          description="Measures the arm edges in the image"
          checked={tracking.autoFit}
          onCheckedChange={(autoFit) => setTracking({ autoFit })}
        />
        <SwitchField
          label="I know my wrist size"
          description="Shows the case at its true size next to your wrist"
          checked={tracking.knownWrist}
          onCheckedChange={(knownWrist) => setTracking({ knownWrist })}
        />
        {typedWristCm(tracking) !== null && (
          <RangeFields controls={WRIST_CONTROLS} values={tracking} onChange={(k, v) => setTracking({ [k]: v })} />
        )}
        <SwitchField
          label="Swap palm / back side"
          description="If the watch face appears on the palm"
          checked={tracking.swapSide}
          onCheckedChange={(swapSide) => setTracking({ swapSide })}
        />
      </SettingsCard>
      {shortcuts && (
        <SettingsCard title="Shortcuts">
          <ShortcutLegend items={SHORTCUTS} />
        </SettingsCard>
      )}
    </>
  );
}
