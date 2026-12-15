'use client';

import { Component, Suspense, useEffect, type ReactNode } from 'react';
import { WATCHES } from '@/lib/watches/catalog';
import { useTryOnStore } from '@/store/tryon-store';
import type { TrackingFrame } from './tracking-frame';
import { WatchModel } from './rig/WatchModel';

function LoadingStatus({ name }: { name: string }) {
  useEffect(() => {
    const { showStatus, hideStatus } = useTryOnStore.getState();
    showStatus(`Loading ${name}…`);
    return hideStatus;
  }, [name]);
  return null;
}

class LoadErrorBoundary extends Component<{ name: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    console.error(err);
    useTryOnStore.getState().showStatus(`Could not load ${this.props.name}`, 3000);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** The currently selected watch, with loading and error states surfaced in the status pill. */
export function WatchSlot({ tracking }: { tracking: TrackingFrame }) {
  const index = useTryOnStore((s) => s.watch.index);
  const def = WATCHES[index];
  return (
    <LoadErrorBoundary key={def.id} name={def.name}>
      <Suspense fallback={<LoadingStatus name={def.name} />}>
        <WatchModel def={def} tracking={tracking} />
      </Suspense>
    </LoadErrorBoundary>
  );
}
