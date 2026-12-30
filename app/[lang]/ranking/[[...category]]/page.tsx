import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AppRow } from '@/components/app-row';
import { dict, type Lang } from '@/lib/i18n';
import { getRanking } from '@/lib/supabase-public';
import { CATEGORIES } from '@/lib/types';

export const revalidate = 30;
export const metadata: Metadata = { title: 'All apps' };
export const generateStaticParams = () => [{ category: [] }];

export default async function Ranking({ params }: { params: Promise<{ lang: string; category?: string[] }> }) {
  const { lang, category } = await params, t = dict(lang as Lang), c = category?.[0];
  if ((category?.length ?? 0) > 1 || (c && !(CATEGORIES as readonly string[]).includes(c))) notFound();
  const apps = await getRanking(c);
  const chip = (href: string, label: string, on: boolean) => <Link key={href} href={href} scroll={false} aria-current={on ? 'page' : undefined} className="tab">{label}</Link>;
  return (
    <>
      <div className="wrap pb-7 pt-10 md:pt-16"><h1 className="text-5xl md:text-7xl">{t.ranking.title}</h1><p className="mt-4 text-lg">{c ? t.ranking.lines[c] : t.ranking.body}</p></div>
      <nav aria-label={t.app.category} className="wrap flex gap-2 overflow-x-auto pb-6 md:flex-wrap">{chip('/ranking', t.ranking.all, !c)}{CATEGORIES.map((x) => chip(`/ranking/${x}`, t.categories[x], x === c))}</nav>
      {apps.length ? <ol className="border-t border-line">{apps.map((a) => <AppRow key={a.id} app={a} t={t} />)}</ol> : (
        <div className="border-t border-line bg-wash"><div className="wrap py-14"><h2 className="text-3xl">{t.ranking.empty}</h2><p className="mt-3">{t.ranking.emptyBody}</p><Link href="/submit" className="btn btn-hot mt-6">{t.nav.launch}</Link></div></div>
      )}
    </>
  );
}
