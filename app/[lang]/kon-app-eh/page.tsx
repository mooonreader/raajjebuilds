import type { Metadata } from 'next';
import { Nominate } from '@/components/app-actions';
import { dict, type Lang } from '@/lib/i18n';

export const metadata: Metadata = { title: { absolute: 'RaajjeBuilds: Kon App Eh?' }, description: 'A video and podcast series where Raajje’s builders tell their own story. Coming soon.', openGraph: { title: 'RaajjeBuilds: Kon App Eh?', description: 'Raajje’s builders tell their own story. Coming soon.', images: [{ url: '/share/kon-app-eh', width: 1200, height: 630 }] } };
export default async function Kon({ params }: { params: Promise<{ lang: string }> }) {
  const k = dict((await params).lang as Lang).kon;
  return (
    <div className="bg-gold text-ink">
      <div className="wrap py-10 md:py-16">
        <p className="text-lg font-bold">{k.kicker}. {k.soon}.</p>
        <h1 className="mt-4 text-[5.6rem] leading-[.95] md:text-[13rem] md:leading-[.9]">{k.title}</h1>
        <div className="mt-10 grid gap-12 md:mt-16 md:grid-cols-2"><p className="display text-3xl leading-tight md:text-4xl">{k.body}</p><section><h2 className="mb-5 text-3xl">{k.nominate}</h2><Nominate /></section></div>
      </div>
    </div>
  );
}
