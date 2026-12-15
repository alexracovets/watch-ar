'use client';

import { useEffect } from 'react';
import { WATCHES } from '@/lib/watches/catalog';
import { useTryOnStore } from '@/store/tryon-store';

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));

/** S snapshot · L landmarks · 1–9 pick a watch · Tab next panel tab (when nothing is focused). */
export function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const s = useTryOnStore.getState();
      const key = e.key.toLowerCase();
      if (key === 's') s.snapshot();
      else if (key === 'l') s.setView({ debug: !s.view.debug });
      else if (e.key === 'Tab' && e.target === document.body) {
        // only when nothing is focused, so Tab still moves focus through the controls
        e.preventDefault();
        s.nextTab();
      } else if (/^[1-9]$/.test(e.key) && s.tab === 'watch') {
        const i = Number(e.key) - 1;
        if (i < WATCHES.length) s.selectWatch(i);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}
