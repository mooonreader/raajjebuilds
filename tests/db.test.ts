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

describe('ranking and the app of the month', () => {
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
  it('ends January at midnight in the Maldives and counts votes from before it', async () => {
    const [r] = await q(`select private.month_end('2027-01-01') e, private.month_start('2027-02-01') f, private.month_start('2027-01-01')::text s`);
    expect([r.e.toISOString(), r.f.toISOString(), r.s]).toEqual(['2027-01-31T19:00:00.000Z', '2027-01-31T19:00:00.000Z', '-infinity']);
  });
  it('shortlists on that month\'s votes, adds team scores, and shows nothing until it is announced', async () => {
    const a = await admin(), o = await user(); const vs = await Promise.all(Array.from({ length: 5 }, () => user()));
    const ids: Record<string, string> = {}; for (const n of ['A', 'B', 'C', 'D']) ids[n] = await liveApp(o, 'App ' + n);
    await q(`update apps set approved_at = now() - interval '90 days'`);
    await q('select private.close_months()'); expect(await q('select * from months')).toEqual([]);
    expect((await rpc(anon, 'health')).month_overdue).toBe(false);
    // Last month is the second month here, so older votes must not count. Minutes before (+) or after (-) it ended.
    const [{ m }] = await q(`select (private.this_month() - interval '1 month')::date::text m`);
    const plan: [string, number, number][] = [['A', 0, 90], ['A', 1, 10], ['A', 2, 9], ['A', 3, 8], ['B', 0, 60], ['B', 1, 50], ['C', 0, 1], ['C', 1, 0], ['C', 2, -1], ['D', 0, 70000], ['D', 1, 70000]];
    const c = await db.connect(); await c.query('set session_replication_role = replica');
    await c.query(`update settings set first_month = $1::date - interval '1 month'`, [m]);
    for (const [x, v, min] of plan) await c.query(`insert into votes select $1, $2, private.month_end($4) - $3::int * interval '1 minute'`, [ids[x], vs[v].id, min, m]);
    await c.query('set session_replication_role = origin'); c.release();
    for (const i of Object.values(ids)) await q('select private.rebuild_milestones($1)', [i]);
    await q('select private.close_months()'); await q('select private.close_months()');
    expect((await rpc(anon, 'health')).month_overdue).toBe(false);
    const board = async () => (await rpc(a.c, 'admin_overview')).months[0];
    expect((await q(`select a.name n, votes from shortlist s join apps a on a.id = s.app_id where month = $1 order by votes desc`, [m]))).toEqual([{ n: 'App A', votes: 4 }, { n: 'App B', votes: 2 }, { n: 'App C', votes: 1 }]);
    const act = (p_action: string, p_app?: string, n?: unknown) => rpc(a.c, 'admin_month', { p_month: m, p_action, p_app, p_scores: n === undefined ? null : { creativity: n, idea: n, useful: n, made: n } });
    expect((await act('announce', ids.A)).error).toBe('unscored');
    for (const bad of [11, -1, 'x', '1e9']) expect((await act('score', ids.A, bad)).error, String(bad)).toBe('score');
    expect((await act('score', ids.D, 5)).error).toBe('not_found');
    for (const [x, n] of [['A', 2], ['B', 9], ['C', 5]] as [string, number][]) expect((await act('score', ids[x], n)).ok).toBe(true);
    expect((await board()).apps.map((x: { name: string; total: number }) => [x.name, x.total])).toEqual([['App B', 90], ['App C', 50], ['App A', 20]]);
    expect((await rpc(anon, 'site_state')).winner).toBeNull();
    expect(JSON.stringify(await rpc(anon, 'get_home'))).not.toMatch(/creativity|shortlist/);
    // Blocking a cheater and counting again keeps the scores.
    await rpc(a.c, 'admin_block', { p_user: vs[3].id, p_on: true, p_reason: 'fake account' });
    expect((await act('recount')).ok).toBe(true);
    expect((await board()).apps.map((x: { name: string; votes: number; made: number }) => [x.name, x.votes, x.made])).toEqual([['App B', 2, 9], ['App C', 1, 5], ['App A', 3, 2]]);
    expect((await act('announce', ids.A)).error).toBe('changed');
    expect((await act('announce', ids.B)).ok).toBe(true);
    for (const x of ['score', 'recount', 'announce']) expect((await act(x, ids.B, 1)).error).toBe('not_allowed');
    expect((await rpc(anon, 'site_state')).winner).toMatchObject({ name: 'App B', month: m });
    expect((await q('select private.badge_list($1) b', [ids.B]))[0].b[0].kind).toBe('month-winner');
    // An app wins once, so it isn't shortlisted again.
    await q(`delete from months where month < $1`, [m]); await q('select private.close_months()');
    expect((await q('select app_id from shortlist where month < $1', [m])).map((x) => x.app_id)).toEqual([ids.D]);
    await q(`delete from months where month = $1`, [m]); await q(`update settings set first_month = $1`, [m]);
    expect((await rpc(anon, 'health')).month_overdue).toBe((await q(`select clock_timestamp() > private.month_end($1) + interval '15 minutes' x`, [m]))[0].x);
  });
});

describe('ads', () => {
  it('stay closed and invisible until they are switched on, then show only approved ones that are running', async () => {
    const a = await admin(), v = await user(), today = (await q(`select (now() at time zone 'Indian/Maldives')::date::text d`))[0].d;
    const ad = (u: { id: string }, o = {}) => ({ p: { spot: 'list', business: 'Test Shop', line: 'We sell test things', url: 'https://example.com', logo: `${u.id}/${crypto.randomUUID()}.webp`, start_on: today, weeks: '2', ...o } });
    expect((await rpc(v.c, 'submit_ad', ad(v))).error).toBe('closed'); await expect(rpc(anon, 'submit_ad', ad(v))).rejects.toMatchObject({ code: '42501' });
    expect((await rpc(a.c, 'submit_ad', ad(a))).ok).toBe(true);
    const id = (await q('select id from ads'))[0].id, logo = (await q('select logo from ads'))[0].logo; expect((await rpc(a.c, 'admin_ad', { p_id: id, p_action: 'approve' })).ok).toBe(true);
    expect(await rpc(anon, 'get_ad', { p_spot: 'list' })).toBeNull(); expect(await rpc(anon, 'image_access', { p_path: logo })).toBeNull();
    expect((await rpc(a.c, 'admin_settings', { p_ads: true })).ok).toBe(true); expect((await q('select submissions_open o from settings'))[0].o).toBe(true);
    expect((await rpc(anon, 'get_home')).ad).toEqual({ business: 'Test Shop', line: 'We sell test things', url: 'https://example.com', logo }); expect(await rpc(anon, 'image_access', { p_path: logo })).toBe('public');
    expect(await rpc(anon, 'get_ad', { p_spot: 'app' })).toBeNull();
    for (const o of [{ url: 'javascript:alert(1)' }, { weeks: 'x' }, { weeks: '99' }, { start_on: '2020-01-01' }, { spot: 'top' }, { line: '' }]) expect((await rpc(v.c, 'submit_ad', ad(v, o))).error, JSON.stringify(o)).toBe('invalid');
    expect((await rpc(v.c, 'submit_ad', ad(a))).error).toBe('images'); expect((await rpc(v.c, 'submit_ad', ad(v))).ok).toBe(true);
    await q(`update ads set start_on = start_on - 14 where id = $1`, [id]); expect(await rpc(anon, 'get_ad', { p_spot: 'list' })).toBeNull();
    await q(`update ads set start_on = $2 where id = $1`, [id, today]); await rpc(a.c, 'admin_ad', { p_id: id, p_action: 'stop' }); expect(await rpc(anon, 'get_ad', { p_spot: 'list' })).toBeNull();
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
      ['admin_settings', { p_open: true }], ['admin_ad', { p_id: z, p_action: 'approve' }], ['admin_month', { p_month: '2027-01-01', p_action: 'announce', p_app: z }], ['admin_export', { p_what: 'apps' }], ['admin_spot', { p: {} }], ['admin_claims', {}], ['admin_claim', { p_id: 1, p_yes: true }], ['log_error', { p_message: 'x', p_path: 'y' }]];
    for (const [f, a] of calls) for (const c of [anon, v.c]) await expect(rpc(c, f, a), f).rejects.toMatchObject({ code: '42501' });
  });
  it('never shows emails or private choices in public answers', async () => {
    const o = await user('secretmail'); const app = await liveApp(o);
    await q('select private.sync_public($1)', [app]);
    const [{ slug }] = await q('select slug from apps');
    const all = JSON.stringify(await Promise.all([rpc(anon, 'get_home'), rpc(anon, 'get_ranking'), rpc(anon, 'get_app', { p_slug: slug }), rpc(anon, 'get_builder', { p_handle: 'test-builder' })]));
    expect(all).toContain('Test Builder'); expect(all).not.toMatch(/secretmail|7771234|viber|phone|test\.example/);
    expect(all).not.toContain(`"owner_id"`);
  });
  it('needs a working phone number and at least one way to be reached', async () => {
    const v = await user(); const send = (o: Record<string, unknown>) => rpc(v.c, 'submit_app', { p: form(v.id, o) });
    for (const phone of [undefined, '', '12345', '1234567', 'call me', '+960 777', '+96012345678', '+0123456789', '777 1234 <b>']) expect((await send({ phone })).error, String(phone)).toBe('phone');
    for (const contact_by of [undefined, [], 'viber', ['pigeon'], ['viber', 'pigeon'], [null]]) expect((await send({ contact_by })).error, JSON.stringify(contact_by)).toBe('contact_by');
    expect(await q('select id from apps')).toEqual([]);
  });
  it('keeps phone numbers in one tidy shape', async () => {
    for (const [phone, want] of [['777-1234', '+9607771234'], ['960 999 1234', '+9609991234'], ['00960 331 1234', '+9603311234'], ['+44 (0)20 7946 0958', '+442079460958'], ['+44 20 7946 0958', '+442079460958']] as const) {
      const v = await user(); const r = await rpc(v.c, 'submit_app', { p: form(v.id, { phone, contact_by: ['sms', 'viber', 'sms'] }) });
      expect(await q('select phone, contact_by from apps where id=$1', [r.id]), phone).toEqual([{ phone: want, contact_by: ['viber', 'sms'] }]);
    }
  });
  it('shows a number only to its owner and the admins, and lets the owner change it', async () => {
    const [o, w, a] = await Promise.all([user(), user(), admin()]);
    const { id } = await rpc(o.c, 'submit_app', { p: form(o.id) });
    expect((await rpc(o.c, 'my_account')).apps[0]).toMatchObject({ phone: '+9607771234', contact_by: ['viber'] });
    expect(JSON.stringify(await rpc(w.c, 'my_account'))).not.toContain('7771234');
    await rpc(o.c, 'submit_app', { p: form(o.id, { phone: '9991234', contact_by: ['call', 'telegram'] }), p_id: id });
    expect((await rpc(a.c, 'admin_overview')).apps[0]).toMatchObject({ phone: '+9609991234', contact_by: ['telegram', 'call'] });
  });
  it('no longer has the job-offers option', async () => {
    const v = await user(), a = await admin();
    await expect(rpc(v.c, 'set_talent', { p_on: true, p_is_18: true })).rejects.toThrow();
    expect(await rpc(v.c, 'my_account')).not.toHaveProperty('talent');
    await expect(rpc(a.c, 'admin_export', { p_what: 'talent' })).rejects.toThrow('not_allowed');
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

describe('spotted apps', () => {
  const spot = async (a: Awaited<ReturnType<typeof admin>>, o = {}) => {
    const { permission: _, ...p } = form(a.id, { url: 'https://found.example.com/', source: 'https://news.example.com/story', screenshots: [], island: 'K. Malé', ...o });
    return rpc(a.c, 'admin_spot', { p });
  };
  it('need approving, say where they came from, and have no builder page, badge or place on the shortlist', async () => {
    const [a, v] = await Promise.all([admin(), user()]), { id } = await spot(a);
    expect(await rpc(anon, 'get_ranking')).toEqual([]);
    for (const url of ['http://www.found.example.com', 'https://FOUND.example.com/']) expect((await spot(a, { url })).error).toBe('duplicate');
    expect((await spot(a, { url: 'https://other.example.com', source: 'javascript:1' })).error).toBe('invalid');
    const { slug } = await rpc(a.c, 'admin_review', { p_id: id, p_action: 'approve' });
    expect(await rpc(anon, 'get_app', { p_slug: slug })).toMatchObject({ spotted: true, handle: null, source: 'https://news.example.com/story', badges: [], island: 'K. Malé' });
    expect(await q('select 1 from profiles')).toEqual([]);
    expect((await rpc(v.c, 'cast_vote', { p_app: id })).ok).toBe(true);
    await q(`insert into months (month) values ('2026-12-01')`); await q(`select private.fill_shortlist('2026-12-01')`);
    expect(await q('select 1 from shortlist')).toEqual([]);
  });
  it('go to the builder once an admin agrees, and only then', async () => {
    const [a, b, x] = await Promise.all([admin(), user('realbuilder'), user()]), { id } = await spot(a), { slug } = await rpc(a.c, 'admin_review', { p_id: id, p_action: 'approve' });
    expect((await rpc(b.c, 'claim_app', { p_app: id, p_proof: 'short' })).error).toBe('invalid');
    await expect(rpc(anon, 'claim_app', { p_app: id, p_proof: 'It is mine, really.' })).rejects.toMatchObject({ code: '42501' });
    await rpc(b.c, 'cast_vote', { p_app: id }); await rpc(x.c, 'cast_vote', { p_app: id });
    for (const u of [b, x]) expect((await rpc(u.c, 'claim_app', { p_app: id, p_proof: 'It is mine, really.' })).ok).toBe(true);
    expect((await rpc(b.c, 'my_account')).apps).toEqual([]);
    const list = await rpc(a.c, 'admin_claims'); expect(list).toHaveLength(2);
    expect((await rpc(a.c, 'admin_claim', { p_id: list.find((c: { email: string }) => c.email === b.email).id, p_yes: true })).ok).toBe(true);
    expect(await rpc(a.c, 'admin_claims')).toEqual([]);
    expect(await rpc(anon, 'get_app', { p_slug: slug })).toMatchObject({ spotted: false, source: null, votes: 1, handle: 'test-builder' });
    expect((await rpc(b.c, 'my_account')).apps).toHaveLength(1);
    expect((await rpc(b.c, 'cast_vote', { p_app: id })).error).toBe('own_app');
    expect((await rpc(x.c, 'claim_app', { p_app: id, p_proof: 'It is mine, really.' })).error).toBe('claimed');
    expect(JSON.stringify(await rpc(anon, 'get_app', { p_slug: slug }))).not.toMatch(/realbuilder|really/);
  });
  it('can be taken down: anyone can ask, and the admin deletes it', async () => {
    const a = await admin(), { id } = await spot(a); await rpc(a.c, 'admin_review', { p_id: id, p_action: 'approve' });
    expect((await rpc(anon, 'report_app', { p_app: id, p_reason: 'remove', p_details: null })).ok).toBe(true);
    expect((await rpc(a.c, 'admin_overview')).reports).toHaveLength(1);
    expect(await rpc(a.c, 'delete_my_app', { p_id: id })).toHaveLength(1); expect(await q('select 1 from apps')).toEqual([]);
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
