'use client';

import { useRef } from 'react';
import { CameraIcon, CircleIcon, FilmIcon, HandIcon, VideoIcon } from 'lucide-react';
import { HintButton } from '@/components/molecules/HintButton';
import { SelectField } from '@/components/molecules/SelectField';
import { SwitchField } from '@/components/molecules/SwitchField';
import { Separator } from '@/components/ui/separator';
import { useTryOnStore } from '@/store/tryon-store';

/**
 * Snapshot, camera/demo switch, camera picker and view toggles.
 * @param compact without the snapshot button, which the phone screen has already
 */
export function StageToolbar({ compact = false }: { compact?: boolean }) {
  const mode = useTryOnStore((s) => s.mode);
  const cameras = useTryOnStore((s) => s.cameras);
  const cameraId = useTryOnStore((s) => s.cameraId);
  const view = useTryOnStore((s) => s.view);
  const recording = useTryOnStore((s) => s.recording);
  const clipInput = useRef<HTMLInputElement>(null);
  const { snapshot, toggleMode, startCamera, startClip, recordClip, setView } = useTryOnStore.getState();

  return (
    <div className="flex flex-wrap items-center gap-2">
      {!compact && (
        <HintButton hint="Save a snapshot" shortcut="S" variant="secondary" onClick={snapshot} disabled={!mode}>
          <CameraIcon data-icon="inline-start" /> Snapshot
        </HintButton>
      )}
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
          onValueChange={(id) => void startCamera({ id })}
        />
      )}
      {!compact && <Separator orientation="vertical" className="mx-1 h-6!" />}
      <SwitchField label="Landmarks" checked={view.debug} onCheckedChange={(debug) => setView({ debug })} />
      <SwitchField label="Mirror" checked={view.mirror} onCheckedChange={(mirror) => setView({ mirror })} />
      {view.debug && (
        <>
          <HintButton
            hint="Save 10 seconds of the plain camera picture"
            variant="outline"
            onClick={() => void recordClip()}
            disabled={mode !== 'camera' || recording}
          >
            <CircleIcon data-icon="inline-start" /> Record clip
          </HintButton>
          <HintButton hint="Track a recorded video" variant="outline" onClick={() => clipInput.current?.click()}>
            <FilmIcon data-icon="inline-start" /> Open clip
          </HintButton>
          <input
            ref={clipInput}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={({ target }) => {
              const file = target.files?.[0];
              if (file) void startClip(file);
              target.value = ''; // so the same clip can be opened again
            }}
          />
        </>
      )}
    </div>
  );
}
