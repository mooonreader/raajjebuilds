import Link from 'next/link';
import { AppRow, Logo } from '@/components/app-row';
import { Countdown } from '@/components/countdown';
import { date, dict, fill, type Lang } from '@/lib/i18n';
import { getHome } from '@/lib/supabase-public';

export const revalidate = 30;

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang, t = dict(lang);
  const { state, apps, winners } = await getHome();
  const full = state.first50 >= 50;
  return (
    <>
      <section className="on-dark bg-ink text-white">
        {state.new_year && <p className="wrap pt-5 font-semibold text-gold">{t.newYear}</p>}
        <div className="wrap grid gap-10 pb-12 pt-8 md:grid-cols-[1.5fr_1fr] md:items-end md:pb-16 md:pt-14">
          <div>
            <h1 className="text-[3.1rem] leading-[.95] xs:text-6xl md:text-[5.75rem]">{t.tagline}</h1>
            <p className="mt-5 max-w-md text-lg text-white/85">{t.description}</p>
          </div>
          <div className="flex flex-col gap-7">
            <Countdown to={state.voting ? state.ends_at : state.starts_at} label={state.voting ? t.home.voteCloses : t.home.opens} />
            <Link href="/submit" className="btn btn-gold min-h-14 text-xl">{t.nav.launch}</Link>
          </div>
        </div>
      </section>
      <div className="bands" aria-hidden="true" />
      {!state.voting && (
        <section className="wrap py-14 md:py-20">
          <h2 className="text-4xl md:text-6xl">{t.home.openTitle}</h2>
          <p className="mt-4 max-w-xl text-lg">{fill(t.home.openBody, { date: date(state.first_week, lang).replace(/ \d{4}$/, '') })}</p>
          <First50 n={state.first50} label={full ? t.home.first50Full : t.home.first50} />
        </section>
      )}
      {state.voting && (
        <section aria-labelledby="week">
          <div className="wrap flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 py-7">
            <h2 id="week" className="text-3xl md:text-4xl">{t.home.thisWeek}</h2><p className="text-mute">{t.home.until}</p>
          </div>
          {apps.length ? <ol className="border-t-[3px] border-ink">{apps.map((a) => <AppRow key={a.id} app={a} t={t} scope="week" />)}</ol> : (
            <div className="border-y-[3px] border-ink bg-wash"><div className="wrap py-14"><h3 className="text-3xl">{t.home.emptyTitle}</h3><p className="mt-3 max-w-md">{t.home.emptyBody}</p><Link href="/submit" className="btn btn-ink mt-6">{t.nav.launch}</Link></div></div>
          )}
        </section>
      )}
      {winners.length > 0 && (
        <section className="wrap py-14 md:py-20" aria-labelledby="win">
          <h2 id="win" className="text-3xl md:text-4xl">{t.home.winners}</h2>
          <ol className="mt-6">
            {winners.map((w) => (
              <li key={w.id} className="relative flex items-center gap-4 border-t-2 border-ink py-4">
                <span className="display num w-10 text-3xl">{w.rank}</span><Logo path={w.logo} className="size-14" />
                <div className="min-w-0 grow"><Link href={`/apps/${w.slug}`} className="display text-xl after:absolute after:inset-0 hover:underline">{w.name}</Link><p className="text-mute">{t.vote.by} {w.builder}</p></div>
                <span className="num shrink-0 font-bold">{w.week_votes} {w.week_votes === 1 ? t.vote.one : t.vote.votes}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      <section className="bg-wash py-14 md:py-20" aria-labelledby="how">
        <div className="wrap">
          <h2 id="how" className="text-3xl md:text-4xl">{t.home.how}</h2>
          <dl className="mt-6">
            {t.home.steps.map(([a, b]) => <div key={a} className="grid gap-x-8 border-t-2 border-ink py-4 md:grid-cols-[1fr_2fr]"><dt className="display text-xl md:text-2xl">{a}</dt><dd className="text-lg">{b}</dd></div>)}
          </dl>
          <p className="mt-6 flex flex-wrap gap-x-8"><Link className="link min-h-11 font-semibold" href="/ranking">{t.home.allTime}</Link><Link className="link min-h-11 font-semibold" href="/rules">{t.footer.rules}</Link></p>
        </div>
      </section>
    </>
  );
}

/** Fifty thin bands. Each approved app colours one in. */
function First50({ n, label }: { n: number; label: string }) {
  const c = ['bg-red', 'bg-gold', 'bg-green'];
  return (
    <figure className="mt-10">
      <div className="flex h-28 gap-[3px] md:h-40 md:gap-1.5" aria-hidden="true">{Array.from({ length: 50 }, (_, i) => <span key={i} className={`grow ${i < n ? c[i % 3] : 'bg-line'}`} />)}</div>
      <figcaption className="mt-4 flex items-baseline gap-3"><span className="display num text-4xl">{Math.min(n, 50)}/50</span><span className="text-lg">{label}</span></figcaption>
    </figure>
  );
}
