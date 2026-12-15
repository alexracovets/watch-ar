'use client';

import { useEffect } from 'react';
import { ControlPanel } from '@/components/organisms/ControlPanel';
import { MobileControls } from '@/components/organisms/MobileControls';
import { StageToolbar } from '@/components/organisms/StageToolbar';
import { TryOnViewport } from '@/components/organisms/TryOnViewport';
import { TryOnTemplate } from '@/components/templates/TryOnTemplate';
import { useHostEvents } from '@/hooks/use-host-events';
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts';
import { useUrlShortcuts } from '@/hooks/use-url-shortcuts';
import { useTryOnStore } from '@/store/tryon-store';

export function TryOnPage() {
  useKeyboardShortcuts();
  useHostEvents();
  useUrlShortcuts();
  useEffect(() => void useTryOnStore.getState().prepare(), []);
  return (
    <TryOnTemplate
      viewport={<TryOnViewport />}
      overlay={<MobileControls />}
      toolbar={<StageToolbar />}
      panel={<ControlPanel />}
    />
  );
}
