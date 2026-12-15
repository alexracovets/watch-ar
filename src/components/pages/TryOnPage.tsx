'use client';

import { ControlPanel } from '@/components/organisms/ControlPanel';
import { StageToolbar } from '@/components/organisms/StageToolbar';
import { TryOnViewport } from '@/components/organisms/TryOnViewport';
import { TryOnTemplate } from '@/components/templates/TryOnTemplate';
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts';
import { useUrlShortcuts } from '@/hooks/use-url-shortcuts';

export function TryOnPage() {
  useKeyboardShortcuts();
  useUrlShortcuts();
  return <TryOnTemplate viewport={<TryOnViewport />} toolbar={<StageToolbar />} panel={<ControlPanel />} />;
}
