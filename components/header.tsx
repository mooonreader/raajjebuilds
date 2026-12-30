'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { Mark } from './mark';
import { useSite } from './providers';

export function Header() {
  const { t, me, ready, signIn } = useSite();
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => { menu.current?.removeAttribute('open'); }, [path]);
  const links = [['/', t.nav.home], ['/ranking', t.nav.ranking], ['/atolls', t.nav.map], ['/about', t.nav.about], ...(me?.admin ? [['/admin', t.nav.admin]] : [])];
  const items = links.map(([href, label]) => (
    <Link key={href} href={href} aria-current={path === href ? 'page' : undefined} className="flex min-h-11 items-center font-semibold underline-offset-8 hover:underline aria-[current=page]:underline aria-[current=page]:decoration-hot aria-[current=page]:decoration-4">{label}</Link>
  ));
  const account = me ? <Link href="/account" className="flex min-h-11 items-center font-semibold hover:underline">{t.nav.account}</Link>
    : <button type="button" disabled={!ready} onClick={() => { menu.current?.removeAttribute('open'); signIn(); }} className="min-h-11 text-start font-semibold hover:underline">{t.nav.signIn}</button>;
  return (
    <header className="relative z-30 bg-wash">
      <div className="wrap flex min-h-19 items-center gap-6">
        <Link href="/" className="logo flex items-center gap-3" aria-label="RaajjeBuilds"><Mark className="size-11" /><span className="display text-2xl">RaajjeBuilds</span></Link>
        <nav aria-label={t.nav.menu} className="ms-auto hidden items-center gap-7 md:flex">{items}{account}<Link href="/submit" className="btn btn-hot min-h-11">{t.nav.launch}</Link></nav>
        <details ref={menu} className="group ms-auto md:hidden">
          <summary className="flex min-h-11 min-w-11 list-none items-center justify-end font-semibold [&::-webkit-details-marker]:hidden">{t.nav.menu}</summary>
          <nav aria-label={t.nav.menu} className="absolute inset-x-0 top-full flex flex-col gap-1 border-t border-line bg-wash shadow-xl px-5 pb-6 pt-3 text-xl">{items}{account}<Link href="/submit" className="btn btn-hot mt-3 text-lg">{t.nav.launch}</Link></nav>
        </details>
      </div>
    </header>
  );
}
