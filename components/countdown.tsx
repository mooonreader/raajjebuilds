'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSite } from './providers';

export function Countdown({ to, label }: { to: string; label: string }) {
  const { t } = useSite();
  const router = useRouter();
  const end = new Date(to).getTime();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let done = false;
    const tick = () => {
      const s = Math.max(0, Math.floor((end - Date.now()) / 1000));
      setLeft(s);
      if (s === 0 && !done) { done = true; setTimeout(() => router.refresh(), 31_000 + Math.random() * 15_000); }
    };
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, [end, router]);
  const p = left === null ? null : [[Math.floor(left / 86400), t.home.d], [Math.floor(left / 3600) % 24, t.home.h], [Math.floor(left / 60) % 60, t.home.m], [left % 60, t.home.s]] as [number, string][];
  return (
    <div role="timer" aria-label={label}>
      <p className="font-semibold">{label}</p>
      <div className="num mt-2 flex gap-4" dir="ltr">
        {(p ?? [[0, t.home.d], [0, t.home.h], [0, t.home.m], [0, t.home.s]] as [number, string][]).map(([v, u]) => (
          <div key={u} className="min-w-[3.25rem]"><div className="display text-4xl md:text-5xl">{p ? String(v).padStart(2, '0') : '––'}</div><div className="mt-1 text-sm">{u}</div></div>
        ))}
      </div>
    </div>
  );
}
