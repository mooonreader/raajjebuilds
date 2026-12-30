import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Admin } from '@/components/admin';
import { sessionClient } from '@/lib/supabase-server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Admin', robots: { index: false } };
/** Checked here, and again inside the database for every single admin action. */
export default async function Page() {
  const { data: me } = await (await sessionClient()).rpc('me');
  if (!me?.admin) notFound();
  return <Admin />;
}
