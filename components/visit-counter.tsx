'use client';
import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { flush, track } from '@/lib/track';

/** Counts pages, how long each one is really on screen, and presses on anything marked data-count="open" or "share:Name". */
export function VisitCounter() {
  const path = usePathname();
  useEffect(() => {
    track('view', { path });
    let from = document.hidden ? 0 : performance.now();
    const stop = () => { const secs = from ? Math.min(Math.round((performance.now() - from) / 1000), 1800) : 0; from = 0; if (secs) track('time', { path, secs }); };
    const change = () => { if (document.hidden) { stop(); flush(); } else from = performance.now(); };
    const leave = () => { stop(); flush(); };
    document.addEventListener('visibilitychange', change); addEventListener('pagehide', leave);
    return () => { stop(); document.removeEventListener('visibilitychange', change); removeEventListener('pagehide', leave); };
  }, [path]);
  useEffect(() => {
    const press = (e: MouseEvent) => {
      const [kind, label] = (e.target as Element).closest?.<HTMLElement>('[data-count]')?.dataset.count?.split(':') ?? [];
      if (kind === 'open' || kind === 'share') track(kind, { label });
    };
    document.addEventListener('click', press, true); return () => document.removeEventListener('click', press, true);
  }, []);
  return null;
}
