import { NextResponse } from 'next/server';
import { sessionClient } from '@/lib/supabase-server';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get('x-forwarded-host'), proto = request.headers.get('x-forwarded-proto') ?? 'https';
  const origin = host ? `${proto}://${host}` : url.origin;
  const raw = url.searchParams.get('next') ?? '/';
  // Only ever return to a page on this site.
  const next = /^\/(?![/\\])[\w\-./]*$/.test(raw) ? raw : '/';
  const code = url.searchParams.get('code');
  if (code) {
    const { error } = await (await sessionClient()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(origin + next);
  }
  return NextResponse.redirect(`${origin}${next}?signin=failed`);
}
