import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { Header } from '@/components/header';
import { Mark } from '@/components/mark';
import { Providers } from '@/components/providers';
import { VisitCounter } from '@/components/visit-counter';
import { SITE_URL } from '@/lib/env';
import { getState } from '@/lib/supabase-public';
import { dict, dir, LANGS, type Lang } from '@/lib/i18n';
import '../globals.css';

const text = localFont({ src: '../../fonts/text.woff2', variable: '--f-text', weight: '100 900' });
const display = localFont({ src: '../../fonts/display.woff2', variable: '--f-display', weight: '800' });
const thaana = localFont({ src: '../../fonts/thaana.woff2', variable: '--f-thaana', weight: '100 900', preload: false });

export const generateStaticParams = () => LANGS.map((lang) => ({ lang }));
export const viewport: Viewport = { themeColor: '#dfe2e5' };
export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const t = dict((await params).lang as Lang);
  return {
    metadataBase: new URL(SITE_URL), title: { default: `RaajjeBuilds: ${t.tagline}`, template: '%s · RaajjeBuilds' }, description: t.description,
    openGraph: { siteName: 'RaajjeBuilds', type: 'website', title: 'RaajjeBuilds', description: t.tagline, images: [{ url: '/share/site', width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image' }, icons: { icon: '/icon.svg', apple: '/apple-icon.png' },
  };
}
export default async function Layout({ children, params }: { children: ReactNode; params: Promise<{ lang: string }> }) {
  const lang = (await params).lang as Lang;
  if (!LANGS.includes(lang)) notFound();
  // The footer must never take the site down with it.
  const t = dict(lang), { ads_on } = await getState().catch(() => ({ ads_on: false }));
  return (
    <html lang={lang} dir={dir(lang)} className={`${text.variable} ${display.variable} ${thaana.variable}`}>
      <body>
        <a href="#main" className="sr-only z-50 bg-hot p-3 font-bold focus:not-sr-only focus:absolute">{t.nav.skip}</a>
        <Providers t={t} lang={lang}>
          <VisitCounter />
          <Header />
          <main id="main" className="grow">{children}</main>
        </Providers>
        <footer className="on-dark bg-case text-white">
          <div className="wrap flex flex-col gap-6 py-10 md:flex-row md:items-center">
            <Mark className="size-12 self-start" />
            <p className="max-w-md">{t.footer.line}</p>
            <nav aria-label={t.footer.terms} className="flex flex-wrap gap-x-6 md:ms-auto">
              {[['/about', t.nav.about], ['/rules', t.footer.rules], ['/privacy', t.footer.privacy], ['/terms', t.footer.terms], ['/contact', t.footer.contact], ...(ads_on ? [['/advertise', t.footer.ads]] : [])].map(([h, l]) => <Link key={h} href={h} className="flex min-h-11 items-center hover:underline">{l}</Link>)}
            </nav>
          </div>
          <p className="wrap pb-10 text-sm opacity-80">{t.footer.disclaimer} <Link href="/contact" className="underline">{t.footer.message}</Link> {t.footer.takedown}</p>
        </footer>
      </body>
    </html>
  );
}
