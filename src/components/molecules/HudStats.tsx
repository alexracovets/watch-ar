import { StatusBadge } from '@/components/atoms/StatusBadge';

export interface HudStatsProps {
  fps: number;
  trackedHand: 'left' | 'right' | null;
}

/** Frame rate and tracking state, shown over the video. */
export function HudStats({ fps, trackedHand }: HudStatsProps) {
  return (
    <div className="flex gap-2">
      <StatusBadge className="font-mono tabular-nums">{fps ? `${fps} fps` : '-- fps'}</StatusBadge>
      <StatusBadge tone={trackedHand ? 'ok' : 'warn'}>{trackedHand ? `${trackedHand} hand` : 'no hand'}</StatusBadge>
    </div>
  );
}
