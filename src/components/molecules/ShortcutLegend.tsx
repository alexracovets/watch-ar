import { Fragment } from 'react';
import { ShortcutKey } from '@/components/atoms/ShortcutKey';

export interface ShortcutItem {
  keys: string[];
  action: string;
}

/** Keyboard shortcuts as "key — action" rows. */
export function ShortcutLegend({ items }: { items: ShortcutItem[] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
      {items.map((it) => (
        <Fragment key={it.action}>
          <dt className="flex gap-1">
            {it.keys.map((k) => (
              <ShortcutKey key={k}>{k}</ShortcutKey>
            ))}
          </dt>
          <dd>{it.action}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
