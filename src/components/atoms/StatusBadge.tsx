import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export type StatusTone = 'neutral' | 'ok' | 'warn';

const DOT: Record<StatusTone, string> = {
  neutral: 'bg-muted-foreground',
  ok: 'bg-emerald-400',
  warn: 'bg-amber-400',
};

/** Translucent pill for overlays on the video (HUD, status line). */
export function StatusBadge({ tone = 'neutral', className, children }: { tone?: StatusTone; className?: string; children: React.ReactNode }) {
  return (
    <Badge variant="secondary" className={cn('h-6 gap-1.5 bg-black/55 px-2.5 text-white/90 backdrop-blur-md', className)}>
      {tone !== 'neutral' && <span className={cn('size-1.5 rounded-full', DOT[tone])} />}
      {children}
    </Badge>
  );
}
