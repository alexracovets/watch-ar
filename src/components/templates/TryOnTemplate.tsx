import type { ReactNode } from 'react';

export interface TryOnTemplateProps {
  viewport: ReactNode;
  toolbar: ReactNode;
  panel: ReactNode;
}

/** Stage (viewport + toolbar) on the left, settings panel on the right; stacked on narrow screens. */
export function TryOnTemplate({ viewport, toolbar, panel }: TryOnTemplateProps) {
  return (
    <div className="grid h-dvh grid-cols-1 grid-rows-[60dvh_auto] max-lg:h-auto lg:grid-cols-[1fr_360px] lg:grid-rows-1">
      <main className="flex min-w-0 flex-col gap-3 p-3.5">
        {viewport}
        {toolbar}
      </main>
      <aside className="flex min-h-0 flex-col border-t bg-card/40 lg:border-t-0 lg:border-l">{panel}</aside>
    </div>
  );
}
