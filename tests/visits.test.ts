import { chromium, devices } from 'playwright-core';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { deviceOf, isBot, sourceOf } from '@/lib/visit-info';
import { admin, anon, db, liveApp, q, reset, rpc, service, user } from './helpers';
import { cookiesFor } from './session.mjs';

const BASE = 'http://localhost:3000', IPHONE = devices['iPhone 14'].userAgent;
const row = (o: object = {}) => ({ visit: crypto.randomUUID(), kind: 'view', path: '/', ...o });
const add = (...rows: object[]) => rpc(service, 'add_visits', { p_rows: rows });
beforeEach(reset);
afterAll(async () => { await reset(); await db.end(); });

describe('where a visit comes from', () => {
  it.each([
    ['https://www.tiktok.com/@x', IPHONE, 'TikTok'], ['', 'iPhone musical_ly_33 BytedanceWebview', 'TikTok'], ['', 'Android Instagram 314', 'Instagram'], ['https://l.facebook.com/x?u=secret', IPHONE, 'Facebook'],
    ['https://www.google.com/', IPHONE, 'Google search'], ['https://t.co/a', IPHONE, 'X'], ['viber', IPHONE, 'Viber'], ['https://news.example.mv/story?id=1', IPHONE, 'news.example.mv'],
    ['https://raajjebuilds.vercel.app/about', IPHONE, null], ['https://accounts.google.com/', IPHONE, null], ['', IPHONE, null], ['<script>', IPHONE, 'script'],
  ])('%s', (from, ua, want) => expect(sourceOf(from, ua, 'raajjebuilds.vercel.app')).toBe(want));
  it('tells devices and bots apart', () => {
    expect([IPHONE, devices['Pixel 7'].userAgent, devices['iPad Mini'].userAgent, devices['Desktop Chrome'].userAgent].map(deviceOf)).toEqual(['iPhone', 'Android phone', 'Tablet', 'Computer']);
    expect([isBot('Googlebot/2.1'), isBot('WhatsApp/2.23'), isBot(''), isBot(IPHONE), isBot('Mozilla/5.0 (iPhone) Viber/21')]).toEqual([true, true, true, false, false]);
  });
});

describe('the numbers', () => {
  it('are only for admins, and only our server can add to them', async () => {
    const u = await user();
    for (const c of [anon, u.c]) {
      await expect(rpc(c, 'admin_visits', { p_days: 7 })).rejects.toMatchObject({ code: '42501' });
      await expect(rpc(c, 'add_visits', { p_rows: [row()] })).rejects.toMatchObject({ code: '42501' });
      expect((await c.from('visits').select()).error?.code).toBe('42501');
    }
  });
  it('count each person once per period, and tell new from returning', async () => {
    const a = await admin(), day = async (n: number) => (await q(`select (private.mv_day(now()) - $1::int)::text d`, [n]))[0].d;
    const back = async (v: string, n: number) => q(`update visits set at = at - $2::int * interval '1 day' where visit = $1`, [v, n]);
    // A: new 3 days ago, back today. B: new today. C: came 20 days ago, back today. D: new 10 days ago only.
    const old = row({ first_today: true }), d = row({ first_today: true }), c = row({ first_today: true });
    await add(old, d, c); await back(c.visit, 20); await back(old.visit, 3); await back(d.visit, 10);
    await add(row({ first_today: true, last_day: await day(3) }), row({ first_today: true }), row({ first_today: true, last_day: await day(20) }), row());
    const seven = await rpc(a.c, 'admin_visits', { p_days: 7 }), today = await rpc(a.c, 'admin_visits', { p_days: 1 }), month = await rpc(a.c, 'admin_visits', { p_days: 30 });
    expect([seven.people, seven.new, seven.visits]).toEqual([3, 2, 5]);
    expect([today.people, today.new]).toEqual([3, 1]);
    expect([month.people, month.new, month.people_before]).toEqual([4, 4, null]);
    expect(seven.chart.map((c: { n: number }) => c.n)).toEqual([0, 0, 0, 1, 0, 0, 3]); expect(today.chart).toHaveLength(24);
  });
  it('compare with the period before once there is enough history', async () => {
    const a = await admin(), v = [row({ first_today: true }), row({ first_today: true })]; await add(...v);
    await q(`update visits set at = at - interval '8 days' where visit = $1`, [v[0].visit]); await q(`update visits set at = at - interval '20 days' where visit = $1`, [v[1].visit]);
    expect(await rpc(a.c, 'admin_visits', { p_days: 7 })).toMatchObject({ people: 0, people_before: 1, visits: 0, secs: null });
  });
  it('follow what people do, page by page and app by app', async () => {
    const a = await admin(), o = await user(); await liveApp(o, 'Seen App'); const [{ slug }] = await q('select slug from apps');
    const visit = crypto.randomUUID(), path = `/apps/${slug}`;
    await add(row({ visit, source: 'TikTok', device: 'iPhone', country: 'MV' }), row({ visit, path }), row({ visit, path, kind: 'time', secs: 42 }), row({ visit, path, kind: 'open' }), row({ visit, path, kind: 'vote' }), row({ visit, path, kind: 'ask' }), row({ visit, path, kind: 'share', label: 'Viber' }), row());
    const s = await rpc(a.c, 'admin_visits', { p_days: 1 });
    expect(s).toMatchObject({ visits: 2, views: 3, left: 1, now: 2, steps: { app: 1, opened: 1, vote: 1, ask: 1, signin: 0, voted: 0 }, shares: [{ name: 'Viber', n: 1 }] });
    expect(s.sources).toContainEqual({ name: 'TikTok', n: 1 }); expect(s.pages).toContainEqual({ name: path, n: 1, secs: 42 }); expect(s.apps).toEqual([{ name: 'Seen App', slug, views: 1, opens: 1, votes: 0 }]);
  });
  it('skip bad rows, keep good ones, and clear out after 90 days', async () => {
    await add(row(), row({ visit: 'x' }), row({ kind: 'hack' }), row({ path: '/a?email=b' }), row({ country: 'maldives' }), row({ kind: 'time', secs: 99999 }), 'x' as never);
    expect(await q('select path, kind from visits')).toEqual([{ path: '/', kind: 'view' }]);
    await add(...Array.from({ length: 31 }, () => row())); expect(await q('select 1 from visits')).toHaveLength(1);
    await add(row()); await q(`update visits set at = now() - interval '91 days' where id = (select min(id) from visits)`); await q('select private.clean_visits()');
    expect(await q('select 1 from visits')).toHaveLength(1);
  });
});

describe('on the site', () => {
  it('counts a real visit, skips admins and people who ask not to be tracked, and shows the numbers', async () => {
    const o = await user('owner'), a = await admin(); await liveApp(o, 'Live App'); const [{ slug }] = await q('select slug from apps');
    const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', `--user-agent=${IPHONE}`] }); // set here too: pages being closed ignore the emulated name
    try {
      const open = async (extra = '') => { const { defaultBrowserType: _, ...d } = devices['iPhone 14']; const c = await b.newContext(d); c.setDefaultTimeout(8000); await c.addInitScript(`Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });${extra}`); return c; };
      const rows = async (n: number) => { for (let i = 0; i < 50; i++) { const r = await q('select * from visits order by id'); if (r.length >= n) return r; await new Promise((r) => setTimeout(r, 200)); } return q('select * from visits order by id'); };
      const c = await open(), p = await c.newPage(); await p.goto(`${BASE}/?utm_source=tiktok`); await p.waitForTimeout(1200);
      await p.locator('footer a[href="/about"]').tap(); await p.waitForURL('**/about'); await p.goto(`${BASE}/apps/${slug}`);
      await p.getByRole('button', { name: /^Vote for Live App/ }).tap(); await p.getByText('Sign in to vote for Live App').first().waitFor(); await p.keyboard.press('Escape');
      await p.evaluate(() => document.querySelector('[data-count=open]')!.addEventListener('click', (e) => e.preventDefault())); await p.locator('[data-count=open]').tap();
      await p.getByRole('button', { name: 'Copy link' }).tap(); await p.goto('about:blank');
      const got = await rows(8), kinds = got.map((r) => `${r.kind} ${r.path}`);
      for (const k of ['view /', 'time /', 'view /about', `view /apps/${slug}`, `vote /apps/${slug}`, `ask /apps/${slug}`, `open /apps/${slug}`, `share /apps/${slug}`]) expect(kinds).toContain(k);
      expect(new Set(got.map((r) => r.visit)).size).toBe(1); expect(got[0]).toMatchObject({ source: 'TikTok', device: 'iPhone', first_today: true, last_day: null }); expect(got.filter((r) => r.first_today)).toHaveLength(1);
      await p.goto(BASE + '/about'); await p.goto('about:blank'); await rows(got.length + 1); const n = (await q('select 1 from visits')).length; expect((await q('select count(*)::int n from visits where first_today'))[0].n).toBe(1); await c.close();

      const no = await open(`Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true });`), np = await no.newPage(); await np.goto(BASE); await np.waitForTimeout(500); await np.goto('about:blank'); await no.close();
      const ac = await open(); await ac.addCookies(await cookiesFor(a.email)); const ap = await ac.newPage(); await ap.goto(BASE); await ap.getByRole('button', { name: 'Menu' }).or(ap.locator('summary')).first().tap(); await ap.getByRole('link', { name: 'Admin' }).last().waitFor(); await ap.goto(BASE + '/about'); await ap.waitForTimeout(300);
      await ap.goto(BASE + '/admin'); await ap.getByRole('button', { name: 'Visitors', exact: true }).tap(); await ap.getByText('Where they come from').waitFor(); await ap.getByText('TikTok').first().waitFor();
      expect(await ap.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await ap.getByRole('button', { name: 'Today' }).tap(); await ap.getByText('Visits by hour today').waitFor(); await ac.close();
      await new Promise((r) => setTimeout(r, 500)); expect(await q('select 1 from visits')).toHaveLength(n);
    } finally { await b.close(); }
  }, 60000);
  it('refuses other sites, and shrugs off nonsense', async () => {
    const send = (body: string, h: Record<string, string> = {}) => fetch(`${BASE}/api/visit`, { method: 'POST', body, headers: { origin: BASE, 'user-agent': IPHONE, ...h } }).then((r) => r.status);
    expect(await send('[]', { origin: 'https://evil.example' })).toBe(403);
    for (const x of ['nope', '{}', '[null,1]', 'x'.repeat(20000)]) expect(await send(x)).toBe(204);
    await send(JSON.stringify([row()]), { 'user-agent': 'Googlebot/2.1' }); expect(await q('select 1 from visits')).toEqual([]);
    await send(JSON.stringify([row()])); expect(await q('select 1 from visits')).toHaveLength(1);
  });
});
