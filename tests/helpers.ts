import { readFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import pg from 'pg';

const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
export const URL_ = env.NEXT_PUBLIC_SUPABASE_URL, KEY = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SECRET = env.SUPABASE_SECRET_KEY;
if (!URL_.includes('127.0.0.1')) throw new Error('Tests only run against the local database.');
export const db = new pg.Pool({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' });
export const q = async (s: string, p: unknown[] = []) => (await db.query(s, p)).rows;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
export const service = createClient(URL_, SECRET, opts);
export const anon = createClient(URL_, KEY, opts);
export type User = { id: string; email: string; c: SupabaseClient };
let n = 0;
export async function user(tag = 'u'): Promise<User> {
  const email = `${tag}-${Date.now()}-${n++}@test.example`;
  const { data, error } = await service.auth.admin.createUser({ email, password: 'local-test-only-1', email_confirm: true });
  if (error) throw error;
  const c = createClient(URL_, KEY, opts);
  const r = await c.auth.signInWithPassword({ email, password: 'local-test-only-1' });
  if (r.error) throw r.error;
  return { id: data.user!.id, email, c };
}
export async function reset() {
  await q(`delete from auth.users`);
  await q(`truncate public.weeks, public.weekly_results, public.badges, public.milestones, public.reports, public.flags, public.nominations, public.attempts, public.admin_log, public.error_log, public.admin_emails, public.apps, public.votes cascade`);
  await q(`update public.settings set first_week='2027-01-08', next_first50=1, submissions_open=true`);
}
export async function admin() {
  const a = await user('admin');
  await q('insert into public.admin_emails values ($1)', [a.email]);
  return a;
}
export const form = (uid: string, o: Record<string, unknown> = {}) => ({
  name: 'Test app', url: 'https://example.com', tagline: 'A tiny app for testing', story: 'I built this to test the site properly.',
  category: 'tools', logo: `${uid}/${crypto.randomUUID()}.webp`, screenshots: [`${uid}/${crypto.randomUUID()}.webp`],
  builder_name: 'Test Builder', permission: true, ...o,
});
export async function rpc(c: SupabaseClient, f: string, a: object = {}) {
  const { data, error } = await c.rpc(f, a);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
}
/** Makes an app that is live in the current week. */
export async function liveApp(owner: User, name = 'Live app', weeksAgo = 0) {
  const r = await rpc(owner.c, 'submit_app', { p: form(owner.id, { name }) });
  await q(`update public.settings set first_week = private.week_of(now()) - 70`);
  await q(`update public.apps set status='approved', slug=$2, approved_at=now(), launch_week=private.week_of(now()) - $3::int*7 where id=$1`, [r.id, name.toLowerCase().replace(/\W+/g, '-') + '-' + r.id.slice(0, 4), weeksAgo]);
  return r.id as string;
}
