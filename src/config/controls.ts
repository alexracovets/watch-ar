import { AVERAGE_WRIST_CM } from '@/lib/tracking/wrist-gauge';

/** Slider definitions: the UI is generated from these, and their defaults seed the store. */
export interface RangeControl {
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  format: (v: number) => string;
}

const percent = (v: number) => `${Math.round(v * 100)}%`;
const degrees = (v: number) => `${Math.round(v)}°`;
const fixed = (digits: number) => (v: number) => v.toFixed(digits);

export const WATCH_FIT_CONTROLS = {
  size: { label: 'Case size', min: 0.6, max: 1.5, step: 0.01, default: 1, format: percent },
  position: { label: 'Position along arm', min: -0.6, max: 1.2, step: 0.01, default: 0.25, format: fixed(2) },
  rotation: { label: 'Rotate around wrist', min: -180, max: 180, step: 1, default: 0, format: degrees },
  tilt: { label: 'Tilt', min: -30, max: 30, step: 1, default: 0, format: degrees },
  snug: { label: 'Strap snugness', min: 0.95, max: 1.25, step: 0.01, default: 1, format: fixed(2) },
} satisfies Record<string, RangeControl>;

export const WATCH_LOOK_CONTROLS = {
  shine: { label: 'Metal shine', min: 0, max: 1, step: 0.01, default: 0.75, format: percent },
  shadow: { label: 'Contact shadow', min: 0, max: 1, step: 0.01, default: 0.45, format: percent },
} satisfies Record<string, RangeControl>;

export const TRACKING_CONTROLS = {
  smoothing: { label: 'Smoothing', min: 0, max: 1, step: 0.01, default: 0.6, format: percent },
  responsiveness: { label: 'Responsiveness', min: 0, max: 1, step: 0.01, default: 0.5, format: percent },
  thickness: { label: 'Wrist thickness ratio', min: 0.5, max: 0.9, step: 0.01, default: 0.68, format: fixed(2) },
  confidence: { label: 'Detection confidence', min: 0.3, max: 0.9, step: 0.05, default: 0.5, format: fixed(2) },
} satisfies Record<string, RangeControl>;

export const WRIST_CONTROLS = {
  wristCm: { label: 'Wrist circumference (cm)', min: 13, max: 23, step: 0.1, default: AVERAGE_WRIST_CM, format: fixed(1) },
} satisfies Record<string, RangeControl>;

export type WatchFitKey = keyof typeof WATCH_FIT_CONTROLS;
export type WatchLookKey = keyof typeof WATCH_LOOK_CONTROLS;
export type TrackingRangeKey = keyof typeof TRACKING_CONTROLS | keyof typeof WRIST_CONTROLS;

export const defaultsOf = <K extends string>(controls: Record<K, RangeControl>) =>
  Object.fromEntries(Object.entries<RangeControl>(controls).map(([k, c]) => [k, c.default])) as Record<K, number>;
