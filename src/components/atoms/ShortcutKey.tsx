import { Kbd } from '@/components/ui/kbd';

/** A keyboard key, e.g. in tooltips and the shortcut legend. */
export function ShortcutKey({ children }: { children: React.ReactNode }) {
  return <Kbd>{children}</Kbd>;
}
