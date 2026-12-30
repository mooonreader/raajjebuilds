import Link from 'next/link';
import type { Card } from '@/lib/types';
import type { Dict } from '@/lib/i18n/en';
import { VoteButton } from './vote-button';

export function AppRow({ app, t, slide }: { app: Card; t: Dict; slide?: boolean }) {
  return (
    <li className="row border-b border-line" style={slide ? { viewTransitionName: `app-${app.id}` } : undefined}>
      <div className="wrap relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 py-5 md:grid-cols-[2.5rem_auto_minmax(0,1fr)_auto] md:gap-6">
        <span className="num hidden text-lg text-mute md:block" aria-hidden="true">{app.rank}</span>
        <Logo path={app.logo} className="app-logo size-14 md:size-16" />
        <div className="min-w-0">
          <h3 className="text-xl md:text-2xl"><Link href={`/apps/${app.slug}`} className="after:absolute after:inset-0 hover:underline">{app.name}</Link></h3>
          <p className="mt-0.5">{app.tagline}</p>
          <p className="mt-0.5 text-[.9375rem] text-mute">{t.vote.by} {app.builder}{app.island ? `, ${app.island}` : ''}{app.spotted && <span className="ms-2 whitespace-nowrap rounded border border-line px-1.5 text-xs">{t.spotted.tag}</span>}</p>
        </div>
        <VoteButton app={{ id: app.id, name: app.name }} votes={app.votes} />
      </div>
    </li>
  );
}
export function Logo({ path, className = 'size-16', eager }: { path: string; className?: string; eager?: boolean }) {
  // Already resized and compressed when uploaded.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/img/${path}`} alt="" width={256} height={256} loading={eager ? 'eager' : 'lazy'} decoding="async" className={`${className} shrink-0 rounded-[22%] bg-white object-cover shadow-[0_0_0_1px_rgb(29_32_36/.18)]`} />;
}
