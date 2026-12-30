// LOCAL TESTING ONLY. Made-up apps to check the design. Refuses to run against a real database.
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import pg from 'pg';
const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
if (!env.NEXT_PUBLIC_SUPABASE_URL.includes('127.0.0.1')) throw new Error('local only');
const s = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const db = new pg.Client('postgresql://postgres:postgres@127.0.0.1:54322/postgres'); await db.connect();
const q = async (t, p) => (await db.query(t, p)).rows;
await q('delete from auth.users'); await q('truncate weeks, weekly_results, admin_emails, settings, attempts, error_log cascade'); await q('insert into settings default values');
const mk = async (email) => (await s.auth.admin.createUser({ email, password: 'local-test-only-1', email_confirm: true })).data.user.id;
const apps = [['Sample One', 'Split the bill after coffee, no awkward maths', '#0b5fff', 'finance', 9], ['Sample Two With A Longer Name', 'See which ferry leaves next and set a reminder before it goes', '#7a1fa2', 'transport', 7], ['Tiny', 'A word game in five minutes', '#e8590c', 'games', 5], ['Sample Four', 'Notes for students that work offline', '#087f5b', 'education', 3], ['Sample Five', 'Find a tutor on your island', '#c2255c', 'education', 1], ['Sample Six', 'Shop stock on one page', '#364fc7', 'business', 0]];
const voters = []; for (let i = 0; i < 12; i++) voters.push(await mk(`voter${i}@test.example`));
const admin = await mk('admin@test.example'); await q("insert into admin_emails values ('admin@test.example')");
const mode = process.argv[2] ?? 'voting';
if (mode === 'voting') await q("update settings set first_week = private.week_of(now()) - 7, next_first50 = 13");
else await q("update settings set first_week = private.week_of(now()) + 7, next_first50 = 8");
for (let w = 0; w < (mode === 'voting' ? 2 : 0); w++) for (const [i, [name, tag, col, cat, n]] of apps.entries()) {
  const o = await mk(`b${w}${i}@test.example`);
  const up = async (svg) => { const p = `${o}/${crypto.randomUUID()}.webp`; await s.storage.from('images').upload(p, await sharp(Buffer.from(svg)).webp().toBuffer(), { contentType: 'image/webp' }); return p; };
  const logo = await up(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="${col}"/><circle cx="256" cy="256" r="130" fill="none" stroke="#fff" stroke-width="56"/></svg>`);
  const shots = []; for (let k = 0; k < 3; k++) shots.push(await up(`<svg xmlns="http://www.w3.org/2000/svg" width="780" height="1600"><rect width="780" height="1600" fill="#f4f4f4"/><rect width="780" height="260" fill="${col}"/>${[0, 1, 2, 3, 4].map((r) => `<rect x="50" y="${330 + r * 230}" width="680" height="190" rx="20" fill="#fff"/>`).join('')}</svg>`));
  const slug = name.toLowerCase().replace(/\W+/g, '-') + (w ? '-old' : '');
  const [{ id }] = await q(`insert into apps (owner_id,name,url,tagline,story,category,logo,screenshots,builder_name,island,permission_confirmed_at,status,slug,approved_at,launch_week,first50_no)
    values ($1,$2,'https://example.com',$3,$4,$5,$6,$7,$8,$9,now(),'approved',$10,now(),private.week_of(now())-$11::int*7,$12) returning id`, [o, name + (w ? ' Old' : ''), tag, 'My cousin kept a list on paper and lost it twice.\n\nSo I built this in two weekends. It is simple on purpose.', cat, logo, shots, 'Test Builder ' + (w * 6 + i + 1), i % 2 ? 'HDh. Kulhudhuffushi' : null, slug, w, w * 6 + i + 1]);
  await q("insert into badges (app_id, kind) values ($1,'first-50')", [id]); await q('select private.sync_public($1)', [id]);
  await q('set session_replication_role = replica');
  for (let v = 0; v < n; v++) await q(`insert into votes select $1,$2, private.week_start_ts(launch_week) + ($3::int * interval '1 hour') from apps where id=$1`, [id, voters[v], v + i]);
  await q('set session_replication_role = origin'); await q('select private.rebuild_milestones($1)', [id]); await q('update apps set vote_count=$2 where id=$1', [id, n]);
}
await q('select private.close_due_weeks()'); await db.end(); console.log('seeded', mode, admin);
