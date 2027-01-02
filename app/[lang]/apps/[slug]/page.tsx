import type { Metadata } from 'next';
import { atollOf } from '@/lib/atolls';
import { AdSpot } from '@/components/ad';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Logo } from '@/components/app-row';
import { Report, Share } from '@/components/app-actions';
import { Spotted } from '@/components/spotted';
import { BadgeKey } from '@/components/badge';
import { Socials } from '@/components/socials';
import { VoteButton } from '@/components/vote-button';
import { SITE_URL } from '@/lib/env';
import { date, dict, fill, type Lang } from '@/lib/i18n';
import { getAd, getApp } from '@/lib/supabase-public';

export const revalidate = 30;
export const generateStaticParams = () => [];
type P = { params: Promise<{ lang: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params, a = await getApp(slug);
  if (!a) return { title: 'Not found', robots: { index: false } };
  const image = { url: `/share/app/${a.slug}`, width: 1200, height: 630, alt: `${a.name} on RaajjeBuilds` };
  return { title: a.name, description: a.tagline, alternates: { canonical: `/apps/${a.slug}` },
    openGraph: { title: `${a.name} on RaajjeBuilds`, description: a.tagline, url: `/apps/${a.slug}`, type: 'article', siteName: 'RaajjeBuilds', images: [image] },
    twitter: { card: 'summary_large_image', images: [image] } };
}

export default async function AppPage({ params }: P) {
  const { slug, lang: l } = await params, lang = l as Lang, t = dict(lang), [a, ad] = await Promise.all([getApp(slug), getAd('app')]);
  if (!a) notFound();
  const atoll = atollOf(a.island), link = `${SITE_URL}/apps/${a.slug}`;
  return (
    <article>
      <header className="bg-wash">
        <div className="wrap grid gap-8 py-10 md:grid-cols-[1fr_auto] md:items-center md:py-16">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:gap-8">
            <Logo path={a.logo} eager className="size-24 md:size-40" />
            <div className="min-w-0"><h1 className="text-5xl md:text-7xl">{a.name}</h1><p className="mt-3 max-w-xl text-xl">{a.tagline}</p>{a.spotted && <Spotted app={{ id: a.id, name: a.name, builder: a.builder, source: a.source }} />}</div>
          </div>
          <div className="flex items-center gap-6 md:flex-col">
            <VoteButton big votes={a.votes} app={{ id: a.id, name: a.name }} />
            {a.votes > 0 && <p className="md:text-center"><span className="display num text-4xl">#{a.rank}</span> <span className="block">{t.app.rank}</span></p>}
          </div>
        </div>
      </header>
      <div className="wrap grid gap-12 py-10 md:grid-cols-[2fr_1fr] md:py-14">
        <div className="min-w-0">
          <a href={a.url} data-count="open" target="_blank" rel="noopener noreferrer nofollow ugc" className="btn btn-hot min-h-14 text-lg">{fill(t.app.visit, { app: a.name })}</a>
          {a.screenshots.length > 0 && <h2 className="sr-only">{t.app.screenshots}</h2>}
          {a.screenshots.length > 0 && <ul tabIndex={0} aria-label={t.app.screenshots} className="-mx-5 mt-8 flex snap-x gap-3 overflow-x-auto px-5 pb-3 md:mx-0 md:px-0">
            {a.screenshots.map((s, i) => (
              <li key={s} className="shrink-0 snap-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/img/${s}`} alt={fill(t.app.shot, { n: i + 1, app: a.name })} loading={i ? 'lazy' : 'eager'} decoding="async" className="h-[26rem] w-auto max-w-[85vw] rounded-xl border border-line object-contain md:max-w-[40rem]" />
              </li>
            ))}
          </ul>}
          <h2 className="mt-12 text-3xl md:text-4xl">{a.spotted ? t.spotted.what : t.app.why}</h2>
          <div className="mt-4 max-w-[42rem] whitespace-pre-line text-lg" dir="auto">{a.story}</div>
          {ad && <div className="mt-10"><AdSpot ad={ad} t={t} /></div>}
        </div>
        <aside className="flex flex-col gap-9">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 border-t border-line pt-5">
            <dt className="text-mute">{t.app.builder}</dt><dd className="font-semibold">{a.handle ? <Link className="link" href={`/builders/${a.handle}`}>{a.builder}</Link> : a.builder}</dd>
            {a.island && <><dt className="text-mute">{t.app.from}</dt><dd className="font-semibold">{atoll ? <Link className="link" href={`/atolls/${atoll.slug}`}>{a.island}</Link> : a.island}</dd></>}
            <dt className="text-mute">{t.app.category}</dt><dd className="font-semibold"><Link className="link" href={`/ranking/${a.category}`}>{t.categories[a.category]}</Link></dd>
            <dt className="text-mute">{t.app.launched}</dt><dd className="font-semibold">{date(a.live_since, lang)}</dd>
          </dl>
          {Object.keys(a.socials).length > 0 && <Socials s={a.socials} />}
          {a.badges.length > 0 && (
            <section><h2 className="text-xl">{t.app.badges}</h2><ul className="mt-3 flex flex-wrap gap-4">
              {a.badges.map((b) => <li key={b.kind} className="w-24 text-center text-sm font-semibold"><BadgeKey kind={b.kind} className="mx-auto size-20" /><span className="mt-1.5 block">{b.kind === 'island' ? b.label : t.badges.names[b.kind]}{b.kind !== 'island' ? ` ${b.label}` : ''}</span></li>)}
            </ul></section>
          )}
          <section><h2 className="mb-3 text-xl">{t.app.share}</h2><Share url={link} text={`${a.name}: ${a.tagline}`} /></section>
          <Report app={{ id: a.id, name: a.name }} />
        </aside>
      </div>
    </article>
  );
}
