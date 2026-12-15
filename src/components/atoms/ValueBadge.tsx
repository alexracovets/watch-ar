import { Badge } from '@/components/ui/badge';

/** Current value of a control, in tabular figures so it doesn't jitter while dragging. */
export function ValueBadge({ children }: { children: React.ReactNode }) {
  return (
    <Badge variant="outline" className="min-w-12 justify-end font-mono tabular-nums">
      {children}
    </Badge>
  );
}
