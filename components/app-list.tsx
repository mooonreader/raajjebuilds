'use client';
import { useState } from 'react';
import type { Ad, Card } from '@/lib/types';
import { Fragment } from 'react';
import { AdSpot } from './ad';
import { AppRow } from './app-row';
import { useSite } from './providers';

/** The home list: most votes first, or newest first. */
export function AppList({ apps, ad }: { apps: Card[]; ad: Ad | null }) {
  const { t } = useSite();
  const [fresh, setFresh] = useState(false);
  const list = fresh ? [...apps].sort((a, b) => b.live_since.localeCompare(a.live_since)) : apps;
  return (
    <>
      <div className="wrap flex flex-wrap items-center justify-between gap-4 py-7">
        <h2 id="apps" className="text-3xl md:text-4xl">{t.home.apps}</h2>
        <div className="flex gap-2">{[false, true].map((x) => <button key={String(x)} type="button" aria-pressed={fresh === x} onClick={() => setFresh(x)} className="min-h-11 rounded border-2 border-ink px-4 font-semibold aria-pressed:bg-ink aria-pressed:text-white">{x ? t.home.fresh : t.home.top}</button>)}</div>
      </div>
      <ol className="border-t-2 border-ink">{list.map((a, i) => <Fragment key={a.id}><AppRow app={a} t={t} />{ad && i === Math.min(4, list.length - 1) && <li><AdSpot ad={ad} t={t} /></li>}</Fragment>)}</ol>
    </>
  );
}
