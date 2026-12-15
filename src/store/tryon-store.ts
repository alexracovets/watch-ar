'use client';

import { create } from 'zustand';
import {
  defaultsOf,
  TRACKING_CONTROLS,
  WATCH_FIT_CONTROLS,
  WATCH_LOOK_CONTROLS,
  type TrackingRangeKey,
  type WatchFitKey,
  type WatchLookKey,
} from '@/config/controls';
import { getFrameSource, type CameraInfo, type SourceMode } from '@/lib/media/frame-source';
import type { HandPreference } from '@/lib/tracking/types';
import { WATCHES } from '@/lib/watches/catalog';

export type PanelTab = 'watch' | 'tracking';
export const PANEL_TABS: PanelTab[] = ['watch', 'tracking'];

export type WatchSettings = Record<WatchFitKey | WatchLookKey, number> & {
  enabled: boolean;
  index: number;
  strapColor: string;
  autoLight: boolean;
};

export type TrackingSettings = Record<TrackingRangeKey, number> & {
  autoFit: boolean;
  swapSide: boolean;
  hand: HandPreference;
};

export interface ViewSettings {
  mirror: boolean;
  debug: boolean;
}

interface TryOnState {
  watch: WatchSettings;
  tracking: TrackingSettings;
  view: ViewSettings;
  tab: PanelTab;

  mode: SourceMode | null;
  frame: { width: number; height: number };
  status: { text: string; visible: boolean };
  cameras: CameraInfo[];
  cameraId: string | null;
  fps: number;
  trackedHand: 'left' | 'right' | null;
  /** renders the current frame to a PNG data URL; registered by the scene */
  capture: (() => string) | null;

  setWatch: (patch: Partial<WatchSettings>) => void;
  selectWatch: (index: number) => void;
  setTracking: (patch: Partial<TrackingSettings>) => void;
  setView: (patch: Partial<ViewSettings>) => void;
  setTab: (tab: PanelTab) => void;
  nextTab: () => void;
  showStatus: (text: string, hideAfterMs?: number) => void;
  hideStatus: () => void;
  startCamera: (deviceId?: string) => Promise<void>;
  startDemo: (opts?: { silent?: boolean }) => void;
  toggleMode: () => void;
  setFrameStats: (stats: { fps?: number; trackedHand?: 'left' | 'right' | null }) => void;
  registerCapture: (fn: (() => string) | null) => void;
  snapshot: () => void;
}

let statusTimer: ReturnType<typeof setTimeout> | undefined;

export const useTryOnStore = create<TryOnState>()((set, get) => ({
  watch: {
    ...defaultsOf(WATCH_FIT_CONTROLS),
    ...defaultsOf(WATCH_LOOK_CONTROLS),
    enabled: true,
    index: 0,
    strapColor: WATCHES[0].strapColor,
    autoLight: true,
  },
  tracking: {
    ...defaultsOf(TRACKING_CONTROLS),
    autoFit: true,
    swapSide: false,
    hand: 'any',
  },
  view: { mirror: true, debug: false },
  tab: 'watch',

  mode: null,
  frame: { width: 1280, height: 720 },
  status: { text: 'Choose camera or demo mode', visible: true },
  cameras: [],
  cameraId: null,
  fps: 0,
  trackedHand: null,
  capture: null,

  setWatch: (patch) => set((s) => ({ watch: { ...s.watch, ...patch } })),

  selectWatch: (index) => {
    const def = WATCHES[index];
    if (!def) return;
    set((s) => ({ watch: { ...s.watch, index, enabled: true, strapColor: def.strapColor } }));
  },

  setTracking: (patch) => {
    set((s) => ({ tracking: { ...s.tracking, ...patch } }));
    if (patch.confidence !== undefined) void getFrameSource().setConfidence(patch.confidence);
  },

  setView: (patch) => set((s) => ({ view: { ...s.view, ...patch } })),

  setTab: (tab) => set({ tab }),
  nextTab: () => set((s) => ({ tab: PANEL_TABS[(PANEL_TABS.indexOf(s.tab) + 1) % PANEL_TABS.length] })),

  showStatus: (text, hideAfterMs = 0) => {
    clearTimeout(statusTimer);
    set({ status: { text, visible: true } });
    if (hideAfterMs) statusTimer = setTimeout(() => get().hideStatus(), hideAfterMs);
  },
  hideStatus: () => set((s) => ({ status: { ...s.status, visible: false } })),

  startCamera: async (deviceId) => {
    const { showStatus, startDemo, tracking } = get();
    const source = getFrameSource();
    try {
      showStatus('Requesting camera…');
      const activeId = await source.startCamera(deviceId, tracking.confidence, () =>
        showStatus('Loading hand-tracking model…'),
      );
      set({ mode: 'camera', frame: { width: source.width, height: source.height }, cameraId: activeId ?? null });
      showStatus('Show your wrist — back of the hand toward the camera', 4000);
      set({ cameras: await source.listCameras() });
    } catch (err) {
      // A denied/dismissed permission prompt is a user choice, not a bug — keep it out of the dev error overlay.
      if (err instanceof DOMException && err.name === 'NotAllowedError') console.warn(err);
      else console.error(err);
      const reason = err instanceof Error ? err.name || err.message : String(err);
      showStatus(`Camera unavailable (${reason}). Starting demo mode.`, 5000);
      startDemo({ silent: true });
    }
  },

  startDemo: ({ silent } = {}) => {
    const source = getFrameSource();
    source.startDemo();
    set({ mode: 'demo', frame: { width: source.width, height: source.height } });
    if (!silent) get().showStatus('Demo mode: synthetic hand (no camera needed)', 3000);
  },

  toggleMode: () => {
    const { mode, startCamera, startDemo } = get();
    if (mode === 'camera') startDemo();
    else void startCamera();
  },

  setFrameStats: (stats) => set(stats),

  registerCapture: (capture) => set({ capture }),

  snapshot: () => {
    const { capture, showStatus } = get();
    if (!capture) return;
    const a = document.createElement('a');
    a.href = capture();
    a.download = `watchar-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    a.click();
    showStatus('Snapshot saved to Downloads', 2000);
  },
}));
