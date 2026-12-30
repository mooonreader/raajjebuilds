import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Share } from '@/components/app-actions';
import { AppRow } from '@/components/app-row';
import { AtollMap, Crown, Heat } from '@/components/atoll-map';
import { ATOLLS, byAtoll, crowned } from '@/lib/atolls';
import { SITE_URL } from '@/lib/env';
import { dict, fill, type Lang } from '@/lib/i18n';
import { getRanking } from '@/lib/supabase-public';

export const revalidate = 30;
export const generateStaticParams = () => [{ code: [] }];
type P = { params: Promise<{ lang: string; code?: string[] }> };

async function load({ params }: P) {
  const { lang, code } = await params, t = dict(lang as Lang), a = code && ATOLLS.find((x) => x.slug === code[0]);
  if (code && (!a || code.length > 1)) notFound();
  const by = byAtoll(await getRanking()), n = a ? by[a.code]?.length ?? 0 : 0;
  const title = a ? fill(n ? (n === 1 ? t.atolls.one : t.atolls.many) : t.atolls.none, { atoll: a.name, n }) : t.atolls.title;
  return { t, a, by, n, title };
}
export async function generateMetadata(p: P): Promise<Metadata> {
  const { t, a, title } = await load(p), path = a ? `/atolls/${a.slug}` : '/atolls', image = { url: `/share/atoll/${a?.slug ?? 'all'}`, width: 1200, height: 630 };
  return { title, description: t.atolls.body, alternates: { canonical: path }, openGraph: { title, description: t.atolls.body, url: path, siteName: 'RaajjeBuilds', images: [image] }, twitter: { card: 'summary_large_image', images: [image] } };
}
export default async function Atolls(p: P) {
  const { t, a, by, n, title } = await load(p);
  const king = crowned(by), counts = Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.length]));
  return (
    <>
      <section className="on-dark bg-case text-white">
        <div className="wrap py-10 md:py-14">
          {a && a.code === king && <Crown className="mb-4 w-20" />}
          <h1 className="max-w-3xl text-5xl md:text-7xl">{title}</h1>
          <p className="mt-4 max-w-xl text-lg">{a ? (a.code === king ? t.atolls.crown : n ? t.atolls.share : t.atolls.empty) : t.atolls.body}</p>
          <div className="mt-6 flex flex-wrap items-center gap-4">{!n && <Link href="/submit" className="btn btn-hot">{t.nav.launch}</Link>}{a && <Link href="/atolls" className="link min-h-11 content-center font-semibold">{t.atolls.all}</Link>}</div>
          <div className="mt-8"><AtollMap counts={counts} only={a?.code} crown={king} /></div>
          <div className="mt-6"><Heat /></div>
        </div>
      </section>
      {a && n > 0 && <ol className="border-b border-line">{by[a.code].map((x) => <AppRow key={x.id} app={x} t={t} />)}</ol>}
      <section className="wrap py-10 md:py-14">
        {a ? <><h2 className="mb-4 text-3xl">{fill(t.atolls.tell, { atoll: a.name })}</h2><Share url={`${SITE_URL}/atolls/${a.slug}`} text={title} /></> : (
          <ul className="grid gap-x-10 sm:grid-cols-2">{[...ATOLLS].sort((x, y) => (counts[y.code] ?? 0) - (counts[x.code] ?? 0)).map((x) => <li key={x.code} className="border-b border-line"><Link href={`/atolls/${x.slug}`} className="flex min-h-13 items-center justify-between gap-4 hover:underline"><span><strong>{x.name}</strong> <span className="text-mute">{x.code}</span></span><span className="num">{counts[x.code] ?? 0} {counts[x.code] === 1 ? t.atolls.app : t.atolls.apps}</span></Link></li>)}</ul>
        )}
      </section>
    </>
  );
}
