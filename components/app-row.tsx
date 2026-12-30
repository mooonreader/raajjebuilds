import Link from 'next/link';
import type { Card } from '@/lib/types';
import type { Dict } from '@/lib/i18n/en';
import { VoteButton } from './vote-button';

const TOP = ['', 'bg-red text-white on-dark', 'bg-gold text-ink', 'bg-green text-white on-dark'];
const PAD = ['', 'py-9 md:py-14', 'py-7 md:py-10', 'py-6 md:py-8'];
const NUM = ['', 'text-[5.5rem] md:text-[11rem]', 'text-[4.25rem] md:text-[8rem]', 'text-[3.5rem] md:text-[6rem]'];

/** The ranking is one lacquer object: the higher the app, the thicker its band. */
export function AppRow({ app, t, scope }: { app: Card; t: Dict; scope: 'week' | 'all' }) {
  const rank = app.rank ?? 0, top = rank >= 1 && rank <= 3;
  return (
    <li className={top ? `${TOP[rank]} border-b-[3px] border-ink` : 'border-b border-line bg-white'}>
      <div className={`wrap relative flex items-center gap-4 md:gap-8 ${top ? PAD[rank] : 'py-5'}`}>
        <div className={`display num shrink-0 leading-[.8] ${top ? `${NUM[rank]} w-[3.4rem] md:w-[9rem]` : 'w-[3.4rem] text-2xl md:w-[9rem] md:text-4xl'}`} aria-label={`#${rank}`}>{rank}</div>
        <div className="flex min-w-0 grow flex-col gap-3 md:flex-row md:items-center md:gap-6">
          <Logo path={app.logo} className={rank === 1 ? 'size-16 md:size-28' : top ? 'size-14 md:size-20' : 'size-12 md:size-16'} />
          <div className="min-w-0">
            <h3 className={rank === 1 ? 'text-3xl md:text-5xl' : top ? 'text-2xl md:text-4xl' : 'text-lg md:text-2xl'}>
              <Link href={`/apps/${app.slug}`} className="after:absolute after:inset-0 hover:underline">{app.name}</Link>
            </h3>
            <p className={`mt-1.5 ${rank === 1 ? 'text-lg md:text-xl' : ''}`}>{app.tagline}</p>
            <p className={`mt-1 text-[.9375rem] ${top ? '' : 'text-mute'}`}>{t.vote.by} {app.builder}{app.island ? `, ${app.island}` : ''}</p>
          </div>
        </div>
        <VoteButton app={{ id: app.id, name: app.name }} votes={(scope === 'week' ? app.week_votes : app.votes) ?? 0} scope={scope} />
      </div>
    </li>
  );
}
export function Logo({ path, className = 'size-16', eager }: { path: string; className?: string; eager?: boolean }) {
  // Already resized and compressed when uploaded.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/img/${path}`} alt="" width={256} height={256} loading={eager ? 'eager' : 'lazy'} decoding="async" className={`${className} shrink-0 rounded-[22%] bg-white object-cover shadow-[0_0_0_2px_var(--color-ink)]`} />;
}
