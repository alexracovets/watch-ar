'use client';

import { CameraIcon, HandIcon, VideoIcon } from 'lucide-react';
import { HintButton } from '@/components/molecules/HintButton';
import { SelectField } from '@/components/molecules/SelectField';
import { SwitchField } from '@/components/molecules/SwitchField';
import { Separator } from '@/components/ui/separator';
import { useTryOnStore } from '@/store/tryon-store';

/** Snapshot, camera/demo switch, camera picker and view toggles under the video. */
export function StageToolbar() {
  const mode = useTryOnStore((s) => s.mode);
  const cameras = useTryOnStore((s) => s.cameras);
  const cameraId = useTryOnStore((s) => s.cameraId);
  const view = useTryOnStore((s) => s.view);
  const { snapshot, toggleMode, startCamera, setView } = useTryOnStore.getState();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <HintButton hint="Save a snapshot" shortcut="S" variant="secondary" onClick={snapshot} disabled={!mode}>
        <CameraIcon data-icon="inline-start" /> Snapshot
      </HintButton>
      <HintButton hint={mode === 'camera' ? 'Switch to the synthetic hand' : 'Use the webcam'} variant="outline" onClick={toggleMode}>
        {mode === 'camera' ? <HandIcon data-icon="inline-start" /> : <VideoIcon data-icon="inline-start" />}
        {mode === 'camera' ? 'Demo hand' : 'Camera'}
      </HintButton>
      {mode === 'camera' && cameras.length > 1 && (
        <SelectField
          label="Camera"
          hideLabel
          className="w-56"
          value={cameraId ?? undefined}
          options={cameras.map((c) => ({ value: c.id, label: c.label }))}
          onValueChange={(id) => void startCamera(id)}
        />
      )}
      <Separator orientation="vertical" className="mx-1 h-6!" />
      <SwitchField label="Landmarks" checked={view.debug} onCheckedChange={(debug) => setView({ debug })} />
      <SwitchField label="Mirror" checked={view.mirror} onCheckedChange={(mirror) => setView({ mirror })} />
    </div>
  );
}
