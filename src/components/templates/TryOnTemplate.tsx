import type { ReactNode } from 'react';

export interface TryOnTemplateProps {
  viewport: ReactNode;
  /** laid over the viewport on narrow screens, where there is no room beside it */
  overlay: ReactNode;
  toolbar: ReactNode;
  panel: ReactNode;
}

/** The picture fills a narrow screen; on a wide one there are a toolbar below and a panel beside it. */
export function TryOnTemplate({ viewport, overlay, toolbar, panel }: TryOnTemplateProps) {
  return (
    <div className="fixed inset-0 lg:grid lg:grid-cols-[1fr_360px]">
      <main className="relative flex h-full min-w-0 flex-col gap-3 lg:p-3.5">
        {viewport}
        <div className="contents lg:hidden">{overlay}</div>
        <div className="hidden lg:block">{toolbar}</div>
      </main>
      <aside className="hidden min-h-0 flex-col border-l bg-card/40 lg:flex">{panel}</aside>
    </div>
  );
}
