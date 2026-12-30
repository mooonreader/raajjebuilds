import { getHealth } from '@/lib/supabase-public';

export const dynamic = 'force-dynamic';
/** Checked every hour. Anything other than 200 sends the team an email. */
export async function GET() {
  try {
    const h = await getHealth();
    const ok = h.overdue_weeks === 0 && h.errors_last_hour < 5;
    return Response.json({ ok, ...h }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
  } catch { return Response.json({ ok: false, db: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
