import Link from 'next/link';
import { AppList } from '@/components/app-list';
import { AtollMap, Heat } from '@/components/atoll-map';
import { byAtoll, crowned } from '@/lib/atolls';
import { Keyboard } from '@/components/keyboard';
import { dict, type Lang } from '@/lib/i18n';
import { getHome } from '@/lib/supabase-public';

export const revalidate = 30;
const month = (d: string) => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d));

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const t = dict((await params).lang as Lang), { state, apps, ad } = await getHome();
  const by = byAtoll(apps), counts = Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length]));
  return (
    <>
      <section className="bg-wash">
        <div className="wrap grid items-center gap-10 pb-14 pt-6 md:pb-20 md:pt-10 lg:grid-cols-[1fr_1.15fr]">
          <div>
            <h1 className="text-[2.9rem] xs:text-6xl md:text-7xl">{t.tagline}<span className="caret" aria-hidden="true" /></h1>
            <p className="mt-5 max-w-lg text-lg">{t.home.intro}</p>
            {state.winner && <p className="mt-5 text-lg">{t.home.winner.replace('{month}', month(state.winner.month))}: <Link href={`/apps/${state.winner.slug}`} className="link font-semibold">{state.winner.name}</Link> {t.home.winnerBy.replace('{builder}', state.winner.builder)}</p>}
            {state.prize_open && <p className="mt-5 max-w-lg">{t.home.prize} <Link href="/rules#month" className="link font-semibold">{t.home.prizeLink}</Link></p>}
          </div>
          <Keyboard />
        </div>
      </section>
      <section aria-labelledby="apps">
        {apps.length ? <AppList apps={apps} ad={ad} nudge={state.prize_open && state.submissions_open} /> : (
          <div className="wrap py-14 md:py-20"><h2 id="apps" className="text-4xl md:text-5xl">{t.home.emptyTitle}</h2><p className="mt-4 max-w-xl text-lg">{t.home.emptyBody}</p></div>
        )}
      </section>
      <section className="on-dark bg-case text-white" aria-labelledby="map">
        <div className="wrap py-14 md:py-20">
          <h2 id="map" className="text-4xl md:text-5xl">{t.atolls.title}</h2>
          <p className="mt-4 max-w-xl text-lg">{t.atolls.body}</p>
          <div className="mt-8"><AtollMap counts={counts} crown={crowned(by)} /></div>
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4"><Heat /><Link href="/atolls" className="link min-h-11 content-center font-semibold">{t.atolls.list}</Link></div>
        </div>
      </section>
      <section className="bg-wash py-14 md:py-20" aria-labelledby="how">
        <div className="wrap">
          <h2 id="how" className="text-3xl md:text-4xl">{t.home.how}</h2>
          <dl className="mt-6">
            {t.home.steps.map(([a, b]) => <div key={a} className="grid gap-x-8 border-t border-mute/40 py-4 md:grid-cols-[1fr_2fr]"><dt className="display text-xl md:text-2xl">{a}</dt><dd className="text-lg">{b}</dd></div>)}
          </dl>
          <p className="mt-6"><Link className="link min-h-11 font-semibold" href="/rules">{t.footer.rules}</Link></p>
        </div>
      </section>
    </>
  );
}
