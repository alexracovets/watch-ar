'use client';

import { create } from 'zustand';
import {
  defaultsOf,
  TRACKING_CONTROLS,
  WRIST_CONTROLS,
  WATCH_FIT_CONTROLS,
  WATCH_LOOK_CONTROLS,
  type TrackingRangeKey,
  type WatchFitKey,
  type WatchLookKey,
} from '@/config/controls';
import { getFrameSource, type CameraChoice, type CameraInfo, type SourceMode } from '@/lib/media/frame-source';
import type { HandPreference } from '@/lib/tracking/types';
import { AVERAGE_WRIST_CM, halfWidthOf } from '@/lib/tracking/wrist-gauge';
import type { WristTrackerOptions } from '@/lib/tracking/wrist-tracker';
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
  /** wristCm is the user's real wrist, not just the starting guess */
  knownWrist: boolean;
  swapSide: boolean;
  hand: HandPreference;
};

/** The wrist size the user entered, or null when it is to be measured. */
export const typedWristCm = (t: TrackingSettings) => (t.knownWrist || !t.autoFit ? t.wristCm : null);

export const trackerOptions = (t: TrackingSettings): WristTrackerOptions => ({
  ...t,
  halfWidth: halfWidthOf((typedWristCm(t) ?? AVERAGE_WRIST_CM) / 100, t.thickness),
  thick: t.thickness,
});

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
  /** counts the times a source was opened: a new one may show another person */
  session: number;
  recording: boolean;
  /** snapshots taken so far */
  photos: number;
  /** set when a shop's page shows the app in a frame */
  host: { buyLabel: string | null } | null;
  /** the hand detector has loaded; the camera picture does not wait for it */
  detectorReady: boolean;
  facing: 'user' | 'environment' | null;
  frame: { width: number; height: number };
  status: { text: string; visible: boolean };
  cameras: CameraInfo[];
  cameraId: string | null;
  fps: number;
  trackedHand: 'left' | 'right' | null;
  /** estimated wrist circumference, null until it has settled */
  wristCm: number | null;
  /** renders the current frame to a PNG data URL; registered by the scene */
  capture: (() => string) | null;

  setWatch: (patch: Partial<WatchSettings>) => void;
  selectWatch: (index: number) => void;
  /** by its id in the catalogue */
  selectProduct: (id: string) => void;
  setHost: (host: TryOnState['host']) => void;
  setTracking: (patch: Partial<TrackingSettings>) => void;
  setView: (patch: Partial<ViewSettings>) => void;
  setTab: (tab: PanelTab) => void;
  nextTab: () => void;
  showStatus: (text: string, hideAfterMs?: number) => void;
  hideStatus: () => void;
  /** load the hand detector ahead of time, so trying on starts at once */
  prepare: () => Promise<void>;
  startCamera: (camera?: CameraChoice) => Promise<void>;
  /** between the front and the rear camera */
  flipCamera: () => Promise<void>;
  startDemo: (opts?: { silent?: boolean }) => void;
  /** replay a recorded video instead of the camera */
  startClip: (file: File) => Promise<void>;
  /** save ten seconds of the plain camera picture as a test clip */
  recordClip: () => Promise<void>;
  toggleMode: () => void;
  setFrameStats: (stats: Partial<Pick<TryOnState, 'fps' | 'trackedHand' | 'wristCm'>>) => void;
  /** does nothing when the size is unchanged, so it can be called for every frame */
  setFrameSize: (width: number, height: number) => void;
  registerCapture: (fn: (() => string) | null) => void;
  /** to the phone's share sheet, or else to Downloads */
  snapshot: () => Promise<void>;
}

const CLIP_MS = 10_000;

function download(url: string, extension: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = `watchar-${new Date().toISOString().replace(/[:.]/g, '-')}.${extension}`;
  a.click();
}

/** Offer a picture to the phone's apps. @returns false where that is not possible */
async function share(url: string) {
  // computers can share too, but there a file is what one expects
  if (!matchMedia('(pointer: coarse)').matches || !navigator.canShare) return false;
  const picture = await (await fetch(url)).blob();
  const files = [new File([picture], 'watch-try-on.png', { type: picture.type })];
  if (!navigator.canShare({ files })) return false;
  try {
    await navigator.share({ files });
    return true;
  } catch (err) {
    return err instanceof DOMException && err.name === 'AbortError'; // changed their mind
  }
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
    ...defaultsOf(WRIST_CONTROLS),
    autoFit: true,
    knownWrist: false,
    swapSide: false,
    hand: 'any',
  },
  view: { mirror: true, debug: false },
  tab: 'watch',

  mode: null,
  session: 0,
  recording: false,
  photos: 0,
  host: null,
  detectorReady: false,
  facing: null,
  frame: { width: 1280, height: 720 },
  status: { text: 'Choose camera or demo mode', visible: true },
  cameras: [],
  cameraId: null,
  fps: 0,
  trackedHand: null,
  wristCm: null,
  capture: null,

  setWatch: (patch) => set((s) => ({ watch: { ...s.watch, ...patch } })),

  selectWatch: (index) => {
    const def = WATCHES[index];
    if (!def) return;
    set((s) => ({ watch: { ...s.watch, index, enabled: true, strapColor: def.strapColor } }));
  },

  selectProduct: (id) => get().selectWatch(WATCHES.findIndex((w) => w.id === id)),
  setHost: (host) => set({ host }),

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

  prepare: async () => {
    try {
      await getFrameSource().prepare(get().tracking.confidence);
      set({ detectorReady: true });
    } catch (err) {
      console.error(err);
      get().showStatus('Hand tracking could not be loaded. Check the connection and reload.');
    }
  },

  startCamera: async (camera) => {
    const { showStatus, hideStatus, startDemo, prepare } = get();
    void prepare();
    const source = getFrameSource();
    try {
      showStatus('Requesting camera…');
      const { deviceId: activeId, facingMode } = await source.startCamera(camera);
      const facing = facingMode === 'environment' || facingMode === 'user' ? facingMode : null;
      set((s) => ({
        mode: 'camera',
        session: s.session + 1,
        frame: { width: source.width, height: source.height },
        cameraId: activeId ?? null,
        facing,
        // a selfie view is a mirror, the rear camera is a window
        view: { ...s.view, mirror: facing !== 'environment' },
      }));
      hideStatus();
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

  flipCamera: () => get().startCamera({ facing: get().facing === 'environment' ? 'user' : 'environment' }),

  startDemo: ({ silent } = {}) => {
    const source = getFrameSource();
    source.startDemo();
    set((s) => ({ mode: 'demo', session: s.session + 1, frame: { width: source.width, height: source.height } }));
    if (!silent) get().showStatus('Demo mode: synthetic hand (no camera needed)', 3000);
  },

  startClip: async (file) => {
    const { showStatus, prepare } = get();
    const source = getFrameSource();
    void prepare();
    try {
      await source.startClip(file);
      set((s) => ({ mode: 'clip', session: s.session + 1, frame: { width: source.width, height: source.height } }));
      showStatus(`Playing ${file.name}`, 3000);
    } catch (err) {
      console.warn(err);
      showStatus(`Could not play ${file.name}`, 4000);
    }
  },

  recordClip: async () => {
    const { showStatus } = get();
    if (get().recording) return;
    set({ recording: true });
    showStatus('Recording 10 seconds…');
    const clip = await getFrameSource().record(CLIP_MS).catch((err: unknown) => {
      console.warn(err);
      return null;
    });
    set({ recording: false });
    if (!clip?.size) {
      showStatus('Recording is not possible here', 3000);
      return;
    }
    const url = URL.createObjectURL(clip);
    download(url, clip.type.includes('mp4') ? 'mp4' : 'webm');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    showStatus('Clip saved to Downloads', 2000);
  },

  toggleMode: () => {
    const { mode, startCamera, startDemo } = get();
    if (mode === 'camera') startDemo();
    else void startCamera();
  },

  setFrameStats: (stats) => set(stats),

  setFrameSize: (width, height) => {
    const { frame } = get();
    if (frame.width !== width || frame.height !== height) set({ frame: { width, height } });
  },

  registerCapture: (capture) => set({ capture }),

  snapshot: async () => {
    const { capture, showStatus } = get();
    if (!capture) return;
    const url = capture();
    set((s) => ({ photos: s.photos + 1 }));
    if (await share(url)) return;
    download(url, 'png');
    showStatus('Snapshot saved to Downloads', 2000);
  },
}));
