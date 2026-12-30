'use client';
import { useEffect, useRef, type ReactNode } from 'react';

/** Marks its content once it scrolls into view, so an animation waits until someone is there to see it. */
export function Seen({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const e = ref.current!, o = new IntersectionObserver(([x]) => { if (x.isIntersecting) { e.dataset.seen = ''; o.disconnect(); } }, { rootMargin: '0px 0px -30% 0px' });
    o.observe(e); return () => o.disconnect();
  }, []);
  return <div ref={ref}>{children}</div>;
}
