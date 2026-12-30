'use client';
import Link from 'next/link';
import { Fragment, useState } from 'react';
import type { Ad, Card } from '@/lib/types';
import { flushSync } from 'react-dom';
import { calm } from '@/lib/fun';
import { AdSpot } from './ad';
import { AppRow } from './app-row';
import { useSite } from './providers';

/** The home list: most votes first, or newest first. */
export function AppList({ apps, ad, nudge }: { apps: Card[]; ad: Ad | null; nudge: boolean }) {
  const { t } = useSite();
  const [fresh, setFresh] = useState(false);
  const list = fresh ? [...apps].sort((a, b) => b.live_since.localeCompare(a.live_since)) : apps;
  // Rows slide to their new places where the browser can do it.
  const show = (x: boolean) => ('startViewTransition' in document && !calm() ? document.startViewTransition(() => flushSync(() => setFresh(x))) : setFresh(x));
  return (
    <>
      <div className="wrap flex flex-wrap items-center justify-between gap-4 py-7">
        <h2 id="apps" className="text-3xl md:text-4xl">{t.home.apps}</h2>
        <div className="flex gap-2">{[false, true].map((x) => <button key={String(x)} type="button" aria-pressed={fresh === x} onClick={() => x !== fresh && show(x)} className="tab">{x ? t.home.fresh : t.home.top}</button>)}</div>
      </div>
      <ol className="border-t border-line">{list.map((a, i) => <Fragment key={a.id}><AppRow app={a} t={t} slide={i < 12} />{nudge && i === Math.min(2, list.length - 1) && <li className="border-b border-line bg-wash"><p className="flex min-h-11 flex-wrap items-center justify-center gap-x-[.35em] px-2 text-[clamp(.72rem,3.1vw,.9375rem)]">{t.home.nudge} <Link href="/submit" className="link inline-flex min-h-11 items-center font-semibold">{t.home.nudgeLink}</Link></p></li>}{ad && i === Math.min(4, list.length - 1) && <li><AdSpot ad={ad} t={t} /></li>}</Fragment>)}</ol>
    </>
  );
}
