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
    await q(`update apps set status = 'hidden' where id=$1`, [app]);
    expect((await rpc(v.c, 'cast_vote', { p_app: app })).error).toBe('not_live');
    await q(`update apps set status = 'approved' where id=$1`, [app]);
    await q('insert into blocked_users values ($1)', [v.id]);
    expect((await rpc(v.c, 'cast_vote', { p_app: app })).error).toBe('blocked');
    // Same rule holds even for the all-powerful server key.
    expect((await service.from('votes').insert({ app_id: app, user_id: o.id })).error?.message).toBe('own_app');
  });
  it('lets people take a vote back', async () => {
    const [o, v] = await Promise.all([user(), user()]);
    const app = await liveApp(o);
    await rpc(v.c, 'cast_vote', { p_app: app });
    expect(await rpc(v.c, 'remove_vote', { p_app: app })).toMatchObject({ ok: true, voted: false, votes: 0 });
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
    const [r] = await q(`select vote_count, (select count(*)::int from milestones) m from apps`);
    expect(r).toEqual({ vote_count: 25, m: 25 });
  });
});

describe('ranking and the January prize', () => {
  it('ranks by votes, breaks ties by who got there first, and never closes voting', async () => {
    const o = await user(); const vs = await Promise.all(Array.from({ length: 3 }, () => user()));
    const [a, b] = [await liveApp(o, 'App A'), await liveApp(o, 'App B')];
    await q(`update apps set approved_at = now() - interval '3 years'`);
    for (const [x, v] of [[a, 0], [b, 0], [b, 1], [a, 1]] as [string, number][]) expect((await rpc(vs[v].c, 'cast_vote', { p_app: x })).ok).toBe(true);
    const names = async () => (await rpc(anon, 'get_ranking')).map((x: { name: string; rank: number }) => `${x.rank} ${x.name}`);
    expect(await names()).toEqual(['1 App B', '2 App A']);
    await rpc(vs[2].c, 'cast_vote', { p_app: a }); expect(await names()).toEqual(['1 App A', '2 App B']);
    expect((await rpc(anon, 'get_ranking', { p_category: 'games' }))).toEqual([]);
    expect((await rpc(anon, 'get_home')).state).toMatchObject({ live_apps: 2, prize_open: true });
  });
  it('ends at midnight on 31 January in the Maldives', async () => {
    expect((await q('select prize_ends_at e from settings'))[0].e.toISOString()).toBe('2027-01-31T19:00:00.000Z');
  });
  it('saves the prize result once, using only votes from before the deadline', async () => {
    const a = await admin(), o = await user(); const vs = await Promise.all(Array.from({ length: 5 }, () => user()));
    const ids: Record<string, string> = {}; for (const n of ['A', 'B', 'C', 'D']) ids[n] = await liveApp(o, 'App ' + n);
    await q(`update apps set approved_at = now() - interval '2 days'`);
    await q('select private.save_prize_result()'); expect(await q('select * from prize_result')).toEqual([]);
    expect((await rpc(anon, 'health')).prize_overdue).toBe(false);
    // Minutes before (+) or after (-) the deadline. A and B tie on 2, B got there first. C has more, but late. D has none.
    const plan: [string, number, number][] = [['A', 0, 90], ['A', 1, 10], ['B', 0, 60], ['B', 1, 50], ['C', 0, 30], ['C', 1, 0], ['C', 2, -1], ['C', 3, -2]];
    const c = await db.connect(); await c.query('set session_replication_role = replica');
    await c.query(`update settings set prize_ends_at = date_trunc('minute', now()) - interval '1 hour'`);
    for (const [x, v, m] of plan) await c.query(`insert into votes select $1, $2, prize_ends_at - $3::int * interval '1 minute' from settings`, [ids[x], vs[v].id, m]);
    await c.query('set session_replication_role = origin'); c.release();
    for (const i of Object.values(ids)) await q('select private.rebuild_milestones($1)', [i]);
    expect((await rpc(anon, 'health')).prize_overdue).toBe(true);
    await q('select private.save_prize_result()'); await rpc(vs[4].c, 'cast_vote', { p_app: ids.A }); await q('select private.save_prize_result()');
    expect(await q('select app_name n, rank, votes from prize_result order by rank')).toEqual([{ n: 'App B', rank: 1, votes: 2 }, { n: 'App A', rank: 2, votes: 2 }, { n: 'App C', rank: 3, votes: 1 }]);
    expect((await rpc(a.c, 'admin_overview')).prize[0].app).toBe('App B');
    expect((await rpc(anon, 'health')).prize_overdue).toBe(false);
    expect((await rpc(anon, 'site_state')).prize_open).toBe(false);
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
      ['admin_settings', { p_open: true }], ['admin_export', { p_what: 'talent' }], ['log_error', { p_message: 'x', p_path: 'y' }]];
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
  it('goes live the moment it is approved, with its own address, profile and island badge', async () => {
    const [a, o, v] = [await admin(), await user(), await user()];
    const mk = async (x = {}) => (await rpc(o.c, 'submit_app', { p: form(o.id, x) })).id;
    const [x, y] = [await mk({ island: 'HDh. Kulhudhuffushi' }), await mk()];
    expect((await rpc(anon, 'get_home')).apps).toEqual([]);
    expect(await rpc(a.c, 'admin_review', { p_id: x, p_action: 'approve' })).toMatchObject({ ok: true, slug: 'test-app' });
    expect((await rpc(a.c, 'admin_review', { p_id: y, p_action: 'approve' })).slug).toBe('test-app-2');
    expect((await rpc(anon, 'get_app', { p_slug: 'test-app' })).badges).toEqual([{ kind: 'island', label: 'HDh. Kulhudhuffushi' }]);
    expect((await rpc(v.c, 'cast_vote', { p_app: x })).ok).toBe(true);
    await rpc(a.c, 'admin_review', { p_id: x, p_action: 'hide' }); expect(await rpc(anon, 'get_app', { p_slug: 'test-app' })).toBeNull();
    expect((await rpc(a.c, 'admin_review', { p_id: x, p_action: 'approve' })).ok).toBe(true);
    expect((await rpc(anon, 'get_app', { p_slug: 'test-app' })).votes).toBe(1);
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
  it('takes reports from guests, and keeps the nomination form shut', async () => {
    const o = await user(); const app = await liveApp(o);
    await expect(rpc(anon, 'nominate', { p_name: 'Someone', p_link: '', p_why: 'They built a great thing.', p_self: false })).rejects.toMatchObject({ code: '42501' });
    expect((await rpc(anon, 'report_app', { p_app: app, p_reason: 'broken', p_details: '' })).ok).toBe(true);
    expect((await rpc(anon, 'report_app', { p_app: app, p_reason: 'zzz', p_details: '' })).error).toBe('invalid');
  });
});
