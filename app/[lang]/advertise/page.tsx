import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AdForm } from '@/components/ad-form';
import { getState } from '@/lib/supabase-public';
import { sessionClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Place an ad', robots: { index: false } };
/** Only admins can open this until ads are switched on. */
export default async function Page() {
  const [{ ads_on }, { data: me }] = await Promise.all([getState(), (await sessionClient()).rpc('me')]);
  if (!ads_on && !me?.admin) notFound();
  return <div className="wrap max-w-2xl! py-10 md:py-16"><AdForm beta={!ads_on} /></div>;
}
