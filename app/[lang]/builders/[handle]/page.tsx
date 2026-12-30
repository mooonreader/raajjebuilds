import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Logo } from '@/components/app-row';
import { BadgeLid } from '@/components/badge';
import { Socials } from '@/components/socials';
import { dict, type Lang } from '@/lib/i18n';
import { getBuilder } from '@/lib/supabase-public';

export const revalidate = 60;
export const generateStaticParams = () => [];
type P = { params: Promise<{ lang: string; handle: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const b = await getBuilder((await params).handle);
  return b ? { title: b.name, description: `Apps by ${b.name} on RaajjeBuilds` } : { title: 'Not found' };
}
export default async function BuilderPage({ params }: P) {
  const { lang, handle } = await params, t = dict(lang as Lang), b = await getBuilder(handle);
  if (!b) notFound();
  return (
    <>
      <header className="on-dark bg-green text-white"><div className="wrap py-12 md:py-20"><h1 className="text-5xl md:text-7xl">{b.name}</h1>{b.island && <p className="mt-3 text-xl">{b.island}</p>}<div className="mt-3"><Socials s={b.socials} /></div></div></header>
      <div className="bands" aria-hidden="true" />
      <section className="wrap py-10 md:py-14"><h2 className="text-3xl">{t.builder.apps}</h2>
        <ul className="mt-5">{b.apps.map((a) => (
          <li key={a.id} className="relative flex flex-wrap items-center gap-4 border-t-2 border-ink py-5">
            <Logo path={a.logo} className="size-16" />
            <div className="min-w-0 grow basis-48"><Link href={`/apps/${a.slug}`} className="display text-2xl after:absolute after:inset-0 hover:underline">{a.name}</Link><p>{a.tagline}</p><p className="num text-mute">{a.votes} {a.votes === 1 ? t.vote.one : t.vote.votes}</p></div>
            <ul className="flex gap-2">{a.badges.map((x) => <li key={x.kind}><BadgeLid kind={x.kind} className="size-14" /><span className="sr-only">{t.badges.names[x.kind]}</span></li>)}</ul>
          </li>
        ))}</ul>
      </section>
    </>
  );
}
