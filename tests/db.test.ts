import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { admin, anon, db, form, liveApp, q, reset, rpc, service, user } from './helpers';

beforeEach(reset);
afterAll(async () => { await reset(); await db.end(); });

describe('voting', () => {
  it('counts one vote per account, even when sent many times at once', async () => {
    const [o, v] = await Promise.all([user('owner'), user('voter')]);
    const app = await liveApp(o);
    const rs = await Promise.all(Array.from({ length: 12 }, () => rpc(v.c, 'cast_vote', { p_app: app })));
    expect(rs.every((r) => r.ok)).toBe(true);
    expect((await q('select vote_count from apps where id=$1', [app]))[0].vote_count).toBe(1);
    expect((await q('select count(*)::int n from votes'))[0].n).toBe(1);
  });
  it('blocks writing straight to the votes table', async () => {
    const [o, v] = await Promise.all([user(), user()]);
    const app = await liveApp(o);
    for (const c of [anon, v.c]) {
      const r = await c.from('votes').insert({ app_id: app, user_id: v.id });
      expect(r.error?.code).toBe('42501');
    }
  });
  it('refuses own app, logged-out votes, apps that are not live, and blocked people', async () => {
    const [o, v] = await Promise.all([user(), user()]);
    const app = await liveApp(o);
    expect((await rpc(o.c, 'cast_vote', { p_app: app })).error).toBe('own_app');
    expect((await rpc(anon, 'cast_vote', { p_app: app })).error).toBe('login');
    await q(`update apps set launch_week = private.week_of(now()) + 7 where id=$1`, [app]);
    expect((await rpc(v.c, 'cast_vote', { p_app: app })).error).toBe('not_live');
    await q(`update apps set launch_week = private.week_of(now()) where id=$1`, [app]);
    await q('insert into blocked_users values ($1)', [v.id]);
    expect((await rpc(v.c, 'cast_vote', { p_app: app })).error).toBe('blocked');
    // Same rule holds even for the all-powerful server key.
    expect((await service.from('votes').insert({ app_id: app, user_id: o.id })).error?.message).toBe('own_app');
  });
  it('lets people take a vote back', async () => {
    const [o, v] = await Promise.all([user(), user()]);
    const app = await liveApp(o);
    await rpc(v.c, 'cast_vote', { p_app: app });
    expect(await rpc(v.c, 'remove_vote', { p_app: app })).toMatchObject({ ok: true, voted: false, votes: 0, week_votes: 0 });
    expect(await rpc(v.c, 'remove_vote', { p_app: app })).toMatchObject({ ok: true, votes: 0 });
  });
  it('slows down repeated attempts by one person without touching others', async () => {
    const [o, v, w] = await Promise.all([user(), user(), user()]);
    const app = await liveApp(o);
    const rs = [];
    for (let i = 0; i < 32; i++) rs.push(await rpc(v.c, i % 2 ? 'remove_vote' : 'cast_vote', { p_app: app }));
    expect(rs.filter((r) => r.error === 'slow_down')).toHaveLength(2);
    expect((await rpc(w.c, 'cast_vote', { p_app: app })).ok).toBe(true);
  });
  it('counts many people voting at the same moment correctly', async () => {
    const o = await user(); const app = await liveApp(o);
    const vs = await Promise.all(Array.from({ length: 25 }, () => user()));
    await Promise.all(vs.map((v) => rpc(v.c, 'cast_vote', { p_app: app })));
    const [r] = await q(`select vote_count, (select count(*)::int from milestones where scope='week') m from apps`);
    expect(r).toEqual({ vote_count: 25, m: 25 });
  });
});

describe('weekly closing', () => {
  it('uses Friday 00:00 to Thursday 23:59 Maldives time', async () => {
    const [r] = await q(`select private.week_of('2027-01-07 18:59:59.999Z')::text a, private.week_of('2027-01-07 19:00Z')::text b,
      private.week_of('2027-01-14 18:59:59Z')::text c, private.week_start_ts('2027-01-08') s, private.week_end_ts('2027-01-08') e`);
    expect(r.a).toBe('2027-01-01'); expect(r.b).toBe('2027-01-08'); expect(r.c).toBe('2027-01-08');
    expect(r.s.toISOString()).toBe('2027-01-07T19:00:00.000Z'); expect(r.e.toISOString()).toBe('2027-01-14T19:00:00.000Z');
    expect((await q(`select schedule from cron.job where jobname='close-week'`))[0].schedule).toBe('0 19 * * 4');
  });
  it('locks winners, breaks ties by who got there first, ignores late votes, gives the right badges', async () => {
    const o = await user(); const vs = await Promise.all(Array.from({ length: 6 }, () => user()));
    const ids: Record<string, string> = {};
    for (const n of ['A', 'B', 'C', 'D', 'E']) ids[n] = await liveApp(o, 'App ' + n, 1);
    // hours after the week opened: A and B both end on 3, B got there first. C has 2 in time + 3 late. D 1. E none.
    const plan: [string, number, number][] = [['A', 0, 1], ['A', 1, 2], ['A', 2, 50], ['B', 0, 3], ['B', 1, 4], ['B', 2, 40],
      ['C', 0, 5], ['C', 1, 167.99], ['C', 2, 168], ['C', 3, 169], ['C', 4, 170], ['D', 0, 6]];
    const c = await db.connect();
    await c.query('set session_replication_role = replica');
    for (const [a, v, h] of plan) await c.query(`insert into votes select id, $2, private.week_start_ts(launch_week) + $3 * interval '1 hour' from apps where id=$1`, [ids[a], vs[v].id, h]);
    await c.query('set session_replication_role = origin'); c.release();
    for (const i of Object.values(ids)) await q('select private.rebuild_milestones($1)', [i]);
    await q(`update apps a set vote_count = (select count(*) from votes where app_id = a.id)`);
    await q('select private.close_due_weeks()'); await q('select private.close_due_weeks()');
    const res = await q(`select right(a.name,1) n, r.rank, r.votes from weekly_results r join apps a on a.id=r.app_id order by rank`);
    expect(res).toEqual([{ n: 'B', rank: 1, votes: 3 }, { n: 'A', rank: 2, votes: 3 }, { n: 'C', rank: 3, votes: 2 }, { n: 'D', rank: 4, votes: 1 }, { n: 'E', rank: 5, votes: 0 }]);
    const b = await q(`select right(a.name,1) n, kind from badges b join apps a on a.id=b.app_id where kind like 'weekly%' order by kind`);
    expect(b).toEqual([{ n: 'B', kind: 'weekly-1' }, { n: 'A', kind: 'weekly-2' }, { n: 'C', kind: 'weekly-3' }]);
    // A late vote changes the all-time ranking, never the locked week.
    await rpc(vs[5].c, 'cast_vote', { p_app: ids.A });
    expect((await q(`select votes from weekly_results where app_id=$1`, [ids.A]))[0].votes).toBe(3);
    const all = await rpc(anon, 'get_ranking');
    expect(all[0].name).toBe('App C'); expect(all[1].name).toBe('App A');
    const home = await rpc(anon, 'get_home');
    expect(home.winners.map((w: { name: string }) => w.name)).toEqual(['App B', 'App A', 'App C']);
  });
  it('handles weeks with no apps and never gives a medal for zero votes', async () => {
    const o = await user(); const id = await liveApp(o, 'Lonely', 1);
    await q('select private.close_due_weeks()');
    expect((await q('select count(*)::int n from weeks'))[0].n).toBe(10);
    expect(await q(`select * from badges where app_id=$1 and kind like 'weekly%'`, [id])).toEqual([]);
    expect((await rpc(anon, 'get_home')).winners).toEqual([]);
  });
  it('will not close a week early', async () => {
    await expect(q('select private.close_week(private.week_of(now()))')).rejects.toThrow('week_still_open');
  });
});

describe('privacy and permissions', () => {
  it('keeps every table shut to browsers, with row-level security on all of them', async () => {
    const v = await user();
    const tables = (await q(`select tablename t, rowsecurity r from pg_tables where schemaname='public'`)) as { t: string; r: boolean }[];
    expect(tables.length).toBeGreaterThan(14);
    expect(tables.filter((t) => !t.r)).toEqual([]);
    for (const { t } of tables) for (const c of [anon, v.c]) {
      expect((await c.from(t).select('*').limit(1)).error?.code, t).toBe('42501');
      expect((await c.from(t).delete().not('ctid', 'is', null)).error, t).toBeTruthy();
    }
  });
  it('stops one person reading or changing another person\'s app', async () => {
    const [a, b] = await Promise.all([user(), user()]);
    const { id } = await rpc(a.c, 'submit_app', { p: form(a.id) });
    expect((await rpc(b.c, 'my_account')).apps).toEqual([]);
    expect((await rpc(b.c, 'submit_app', { p: form(b.id), p_id: id })).error).toBe('not_editable');
    expect(await rpc(b.c, 'delete_my_app', { p_id: id })).toBeNull();
    expect((await rpc(b.c, 'submit_app', { p: form(a.id) })).error).toBe('images');
    expect((await q('select count(*)::int n from apps'))[0].n).toBe(1);
  });
  it('keeps admin tools shut to normal people and guests', async () => {
    const v = await user(); const z = crypto.randomUUID();
    const calls: [string, object][] = [['admin_overview', {}], ['admin_review', { p_id: z, p_action: 'approve' }], ['admin_edit_app', { p_id: z, p: {} }],
      ['admin_block', { p_user: z, p_on: true }], ['admin_votes', { p_app: z }], ['admin_resolve', { p_kind: 'flag', p_id: 1 }],
      ['admin_settings', { p_first_week: '2027-01-08', p_new_year: true, p_open: true }], ['admin_export', { p_what: 'talent' }], ['log_error', { p_message: 'x', p_path: 'y' }]];
    for (const [f, a] of calls) for (const c of [anon, v.c]) await expect(rpc(c, f, a), f).rejects.toMatchObject({ code: '42501' });
  });
  it('never shows emails or private choices in public answers', async () => {
    const o = await user('secretmail'); const app = await liveApp(o);
    await rpc(o.c, 'set_talent', { p_on: true, p_is_18: true });
    await q('select private.sync_public($1)', [app]);
    const [{ slug }] = await q('select slug from apps');
    const all = JSON.stringify(await Promise.all([rpc(anon, 'get_home'), rpc(anon, 'get_ranking'), rpc(anon, 'get_app', { p_slug: slug }), rpc(anon, 'get_builder', { p_handle: 'test-builder' })]));
    expect(all).toContain('Test Builder'); expect(all).not.toMatch(/secretmail|talent|test\.example/);
    expect(all).not.toContain(`"owner_id"`);
  });
  it('only accepts the job-offers option from people who say they are 18+', async () => {
    const v = await user();
    expect((await rpc(v.c, 'my_account')).talent).toBe(false);
    expect((await rpc(v.c, 'set_talent', { p_on: true, p_is_18: false })).error).toBe('age');
  });
  it('hides images of apps that are not live', async () => {
    const [a, b] = await Promise.all([user(), user()]); const f = form(a.id);
    await rpc(a.c, 'submit_app', { p: f });
    expect(await rpc(anon, 'image_access', { p_path: f.logo })).toBeNull();
    expect(await rpc(b.c, 'image_access', { p_path: f.logo })).toBeNull();
    expect(await rpc(a.c, 'image_access', { p_path: f.logo })).toBe('private');
    expect((await b.c.storage.from('images').upload(`${b.id}/x.webp`, new Blob(['x'], { type: 'image/webp' }))).error).toBeTruthy();
  });
  it('erases everything about a person when their account goes', async () => {
    const [o, v] = await Promise.all([user(), user()]); const app = await liveApp(o);
    await rpc(v.c, 'cast_vote', { p_app: app });
    await service.auth.admin.deleteUser(v.id);
    expect((await q('select vote_count from apps'))[0].vote_count).toBe(0);
    await service.auth.admin.deleteUser(o.id);
    expect(await q('select id from apps')).toEqual([]);
  });
});

describe('submitting and approving', () => {
  it('cleans text and refuses bad links, long lines and missing permission', async () => {
    const o = await user();
    const bad = async (x: object) => (await rpc(o.c, 'submit_app', { p: form(o.id, x as Record<string, unknown>) })).error;
    for (const url of ['javascript:alert(1)', 'ftp://a.com', 'https://user:pw@evil.com', 'https://localhost/x', 'https://a.com/"><script>', 'data:text/html,x', 'https://x.internal'])
      expect(await bad({ url }), url).toBe('invalid');
    expect(await bad({ tagline: 'x'.repeat(81) })).toBe('invalid');
    expect(await bad({ permission: false })).toBe('permission');
    expect(await bad({ screenshots: [] })).toBe('invalid');
    expect(await bad({ socials: { x: 'javascript:1' } })).toBe('invalid');
    expect((await rpc(o.c, 'submit_app', { p: form(o.id, { name: '  Nice\u202E \u200Bapp\n ' }) })).ok).toBe(true);
    expect((await q('select name from apps'))[0].name).toBe('Nice app');
  });
  it('approves, gives First 50 once, makes a profile, and waits for the chosen Friday', async () => {
    const [a, o] = [await admin(), await user()];
    await q(`update settings set next_first50 = 50`);
    const mk = async (x = {}) => (await rpc(o.c, 'submit_app', { p: form(o.id, x) })).id;
    const [x, y] = [await mk({ island: 'HDh. Kulhudhuffushi' }), await mk()];
    expect((await rpc(a.c, 'admin_review', { p_id: x, p_action: 'approve', p_week: '2027-01-01' })).error).toBe('week_passed');
    expect((await rpc(a.c, 'admin_review', { p_id: x, p_action: 'approve', p_week: '2027-01-09' })).error).toBe('pick_a_friday');
    expect(await rpc(a.c, 'admin_review', { p_id: x, p_action: 'approve', p_week: '2027-01-08' })).toMatchObject({ ok: true, slug: 'test-app' });
    expect((await rpc(a.c, 'admin_review', { p_id: y, p_action: 'approve', p_week: '2027-01-08' })).slug).toBe('test-app-2');
    expect(await q('select kind from badges order by kind')).toEqual([{ kind: 'first-50' }, { kind: 'island' }]);
    expect((await rpc(anon, 'site_state')).first50).toBe(50);
    expect(await rpc(anon, 'get_app', { p_slug: 'test-app' })).toBeNull();
    expect((await rpc(anon, 'get_home')).apps).toEqual([]);
    await rpc(a.c, 'admin_review', { p_id: x, p_action: 'hide' });
    expect((await rpc(a.c, 'admin_review', { p_id: x, p_action: 'approve' })).ok).toBe(true);
    expect((await rpc(o.c, 'submit_app', { p: form(o.id), p_id: x })).error).toBe('not_editable');
  });
  it('drops an app from Top 10 when it falls out', async () => {
    const o = await user(); const ids: string[] = [];
    for (let i = 0; i < 11; i++) ids.push(await liveApp(o, 'T' + i));
    await q(`update apps set vote_count = 20 - substr(name,2)::int`);
    const has = async (i: number) => (await q('select private.badge_list($1) b', [ids[i]]))[0].b.some((b: { kind: string }) => b.kind === 'top-10');
    expect([await has(9), await has(10)]).toEqual([true, false]);
    await q(`update apps set vote_count = 100 where id=$1`, [ids[10]]);
    expect([await has(9), await has(10)]).toEqual([false, true]);
  });
  it('blocking removes votes and hides apps, and spikes are flagged without blocking anyone', async () => {
    const [a, o, v] = [await admin(), await user(), await user()]; const app = await liveApp(o);
    await rpc(v.c, 'cast_vote', { p_app: app });
    await rpc(a.c, 'admin_block', { p_user: v.id, p_on: true, p_reason: 'fake' });
    expect(await q(`select vote_count, (select count(*)::int from milestones) m from apps`)).toEqual([{ vote_count: 0, m: 0 }]);
    const c = await db.connect();
    await c.query(`insert into auth.users (id, email, created_at) select gen_random_uuid(), 'bulk'||i||'@test.example', now() from generate_series(1,65) i`);
    await c.query(`insert into votes (app_id, user_id) select $1, id from auth.users where email like 'bulk%'`, [app]); c.release();
    await q('select private.scan_votes()'); await q('select private.scan_votes()');
    expect((await q('select kind from flags order by kind')).map((f) => f.kind)).toEqual(['new-accounts', 'spike']);
    expect((await rpc(a.c, 'admin_overview')).flags).toHaveLength(2);
    expect((await q('select vote_count from apps'))[0].vote_count).toBe(65);
  });
  it('takes nominations and reports from guests', async () => {
    const o = await user(); const app = await liveApp(o);
    expect((await rpc(anon, 'nominate', { p_name: 'Someone', p_link: '', p_why: 'They built a great thing.', p_self: false })).ok).toBe(true);
    expect((await rpc(anon, 'report_app', { p_app: app, p_reason: 'broken', p_details: '' })).ok).toBe(true);
    expect((await rpc(anon, 'report_app', { p_app: app, p_reason: 'zzz', p_details: '' })).error).toBe('invalid');
  });
});
