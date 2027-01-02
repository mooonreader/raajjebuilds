import { sameOrigin, serviceClient } from '@/lib/supabase-server';
import { deviceOf, isBot, sourceOf } from '@/lib/visit-info';

const done = () => new Response(null, { status: 204 });
/** Takes visit counts from our own pages. Uses the browser name and country to sort them, and stores neither the browser name nor the internet address. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const ua = req.headers.get('user-agent') ?? '', host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '';
  // Test copies of the site share the real database, so they don't count.
  if (isBot(ua) || (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production')) return done();
  try {
    if (Number(req.headers.get('content-length') ?? 0) > 16_000) return done();
    const body = await req.text(), list: unknown = body.length > 16_000 ? null : JSON.parse(body);
    if (!Array.isArray(list)) return done();
    const code = req.headers.get('x-vercel-ip-country'), country = code && /^[A-Z]{2}$/.test(code) ? code : null, device = deviceOf(ua);
    const rows = list.slice(0, 30).filter((e) => e && typeof e === 'object').map((e) => ({
      visit: e.visit, kind: e.kind, path: e.path, label: e.label, secs: e.secs, first_today: e.first_today, last_day: e.last_day, device, country,
      source: typeof e.from === 'string' ? sourceOf(e.from.slice(0, 500), ua, host) : null,
    }));
    if (rows.length) await serviceClient().rpc('add_visits', { p_rows: rows });
  } catch { /* counting must never get in the way of the site */ }
  return done();
}
