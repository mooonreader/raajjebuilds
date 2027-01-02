import { chromium, devices, type Browser, type BrowserContext, type Page } from 'playwright-core';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { admin, db, liveApp, q, reset, user, type User } from './helpers';
import { cookiesFor } from './session.mjs';

const BASE = 'http://localhost:3000';
let b: Browser, owner: User, app: string, slug: string;
const as = async (u: User | null, device = 'iPhone 14', ua?: string) => {
  const { defaultBrowserType: _, ...d } = devices[device];
  const c = await b.newContext({ ...d, ...(ua ? { userAgent: ua } : {}) });
  if (u) await c.addCookies(await cookiesFor(u.email));
  return c;
};
const open = async (c: BrowserContext, path: string) => { const p = await c.newPage(); await p.goto(BASE + path); return p; };
const votes = async (id = app) => (await q('select vote_count n from apps where id=$1', [id]))[0].n;
const png = (w = 900, h = 1800) => sharp({ create: { width: w, height: h, channels: 3, background: '#0b5fff' } }).png().toBuffer();
const says = (p: Page, t: string | RegExp) => p.getByText(t).first().waitFor({ timeout: 8000 });

beforeAll(async () => {
  await reset(); b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  owner = await user('owner'); app = await liveApp(owner, 'Live App'); slug = (await q('select slug from apps'))[0].slug;
});
afterAll(async () => { await b.close(); await reset(); await db.end(); });

describe('voting on a phone', () => {
  for (const device of ['iPhone 14', 'Pixel 7']) it(`votes, keeps the vote after a reload, and takes it back (${device} size)`, async () => {
    const c = await as(await user(), device), p = await open(c, `/apps/${slug}`), before = await votes();
    await p.getByRole('button', { name: /^Vote for Live App/ }).tap();
    await says(p, /^Your vote for Live App is counted/);
    expect(await votes()).toBe(before + 1);
    await p.reload();
    const undo = p.getByRole('button', { name: /^Remove your vote/ }); await undo.waitFor(); await undo.tap();
    await says(p, /^Vote removed/); expect(await votes()).toBe(before); await c.close();
  });
  it('asks a guest to sign in, then finishes the same vote afterwards', async () => {
    const c = await as(null), p = await open(c, `/apps/${slug}`), u = await user(), before = await votes();
    await p.getByRole('button', { name: /^Vote for Live App/ }).tap();
    await says(p, 'Sign in to vote for Live App');
    const go = p.waitForRequest((r) => r.url().includes('/auth/v1/authorize'));
    await p.getByRole('button', { name: 'Continue with Google' }).tap();
    const url = new URL((await go).url());
    expect(url.searchParams.get('provider')).toBe('google');
    expect(url.searchParams.get('redirect_to')).toBe(`${BASE}/auth/callback?next=${encodeURIComponent(`/apps/${slug}`)}`);
    await c.addCookies(await cookiesFor(u.email));
    const back = await open(c, `/apps/${slug}`);
    await says(back, /^Your vote for Live App is counted/); expect(await votes()).toBe(before + 1); await c.close();
  });
  it('offers GitHub only when it is switched on', async () => {
    for (const github of [false, true]) {
      const c = await as(null), p = await c.newPage(); await p.route('**/auth/v1/settings', (r) => r.fulfill({ json: { external: { github } }, headers: { 'access-control-allow-origin': '*' } }));
      await p.goto(`${BASE}/apps/${slug}`); const got = p.waitForResponse((r) => r.url().includes('/auth/v1/settings') && r.request().method() === 'GET');
      await p.getByRole('button', { name: /^Vote for Live App/ }).tap(); await got; await p.waitForTimeout(200);
      const b = p.getByRole('button', { name: 'Continue with GitHub' }); expect(await b.count()).toBe(github ? 1 : 0);
      if (github) { const go = p.waitForRequest((r) => r.url().includes('/auth/v1/authorize')); await b.tap(); expect(new URL((await go).url()).searchParams.get('provider')).toBe('github'); }
      await c.close();
    }
  });
  it('shows builders a clear message for their own app', async () => {
    const c = await as(owner), p = await open(c, `/apps/${slug}`);
    await p.locator('.vote[aria-disabled=true]').tap({ force: true }); await says(p, /^This is your app, so you can’t vote for it/); await c.close();
  });
  it('explains when the connection drops', async () => {
    const c = await as(await user()), p = await open(c, `/apps/${slug}`); await p.waitForLoadState('networkidle'); await c.setOffline(true);
    await p.getByRole('button', { name: /^Vote for/ }).tap(); await says(p, /couldn’t reach the site/); await c.close();
  });
});

describe('inside TikTok and Instagram', () => {
  it.each([
    ['TikTok on Android', 'Mozilla/5.0 (Linux; Android 13; SM-A135F; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 trill_2023 BytedanceWebview/d8a21c6', true],
    ['Instagram on Android', 'Mozilla/5.0 (Linux; Android 14; Pixel 7 Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/121.0 Mobile Safari/537.36 Instagram 314.0', true],
    ['TikTok on iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_33.0.0 BytedanceWebview/d8a21c6', false],
    ['Instagram on iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0', false],
  ])('%s: shows "Open in your browser" and no Google button', async (_n, ua, android) => {
    const c = await as(null, 'iPhone 14', ua), p = await open(c, `/apps/${slug}`);
    await p.getByRole('button', { name: /^Vote for/ }).tap(); await says(p, 'Open in your browser');
    expect(await p.getByRole('button', { name: 'Continue with Google' }).count()).toBe(0);
    if (android) expect(await p.getByRole('link', { name: 'Open in browser' }).getAttribute('href')).toMatch(/^intent:\/\/localhost.*scheme=http;/);
    else await says(p, /Open in browser/);
    await p.getByRole('button', { name: 'Copy link' }).last().waitFor(); await c.close();
  });
});

describe('submitting, approving and deleting', () => {
  it('goes from an empty form to a live app, with a draft that survives', async () => {
    const u = await user('newbuilder'), a = await admin(), c = await as(u, 'Pixel 7'); let p = await open(c, '/submit');
    await p.getByRole('button', { name: 'Send for review' }).tap(); await says(p, /^Add your app’s name/); await says(p, /^Add a logo/); await says(p, /^Add a number/); await says(p, /^Tick at least one/);
    await p.getByLabel('App name').fill('Draft App'); await p.getByLabel('Link', { exact: false }).first().fill('example.com/app'); await p.waitForTimeout(600);
    await p.reload(); expect(await p.getByLabel('App name').inputValue()).toBe('Draft App');
    await p.getByLabel('What is it, in one line?').fill('A small app made for this test'); await p.getByLabel('Why I built this').fill('<b>I wanted</b> to see the whole thing work.');
    await p.getByLabel('Category').selectOption('tools');
    await p.getByTestId('logo').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }); await says(p, /isn’t a picture we can use/);
    await p.getByTestId('logo').setInputFiles({ name: 'l.png', mimeType: 'image/png', buffer: await png(600, 600) });
    await p.route('**/api/upload**', (r) => r.abort(), { times: 1 });
    await p.getByTestId('shots').setInputFiles({ name: 's.png', mimeType: 'image/png', buffer: await png() }); await says(p, /didn’t upload/);
    await p.getByRole('button', { name: 'Try again' }).tap(); await p.waitForFunction(() => document.querySelectorAll('form img').length === 2);
    await p.getByLabel('Your name or team name').fill('Draft Builder'); await p.getByLabel('Your island').fill('K. Malé');
    await p.getByLabel('Your contact number').fill('777 1234'); await p.getByLabel('Viber').check(); await p.getByLabel('Phone call').check();
    await p.getByLabel('I built this or have permission').check(); await p.getByRole('button', { name: 'Send for review' }).tap(); await says(p, 'Got it. Thank you.');
    const [row] = await q(`select * from apps where name='Draft App'`);
    expect(row).toMatchObject({ status: 'pending', url: 'https://example.com/app', island: 'K. Malé', phone: '+9607771234', contact_by: ['viber', 'call'] });
    const img = `${BASE}/img/${row.logo}`; expect((await fetch(img)).status).toBe(404);
    expect((await fetch(`${BASE}/share/app/draft-app`)).status).toBe(404);

    const ac = await as(a), ap = await open(ac, '/admin'); const ok = ap.getByRole('button', { name: 'Approve and go live' });
    expect(await ok.isDisabled()).toBe(true); await ap.getByLabel(/I opened it/).check();
    await says(ap, '+9607771234'); await says(ap, 'Viber, Phone call');
    await ok.tap(); await says(ap, 'Draft App is live.'); await ac.close();
    p = await open(c, '/apps/draft-app'); await says(p, 'Draft Builder'); expect(await p.content()).not.toContain('7771234'); expect(await p.locator('article b').count()).toBe(1); // only the vote number: typed <b> stays text
    const r = await fetch(img); expect(r.status).toBe(200); expect(r.headers.get('cache-control')).toContain('public');
    const meta = await p.locator('meta[property="og:image"]').getAttribute('content'); expect(meta).toBe(`${BASE}/share/app/draft-app`);
    const pre = await fetch(meta!); expect(pre.headers.get('content-type')).toBe('image/jpeg'); expect((await pre.arrayBuffer()).byteLength).toBeLessThan(250_000);

    p = await open(c, '/account'); await p.getByRole('button', { name: 'Delete my account' }).tap(); await p.getByRole('button', { name: 'Yes, delete everything' }).tap();
    await says(p, 'Your account and data are deleted.');
    expect(await q('select 1 from auth.users where id=$1', [u.id])).toEqual([]); expect(await q(`select 1 from storage.objects where name like $1`, [u.id + '%'])).toEqual([]);
    await c.close();
  });
  it('lets the team score the shortlist and announce the app of the month', async () => {
    const a = await admin(), c = await as(a, 'Pixel 7'), v = await user();
    await q(`insert into votes (app_id, user_id) values ($1, $2) on conflict do nothing`, [app, v.id]);
    await q(`insert into months (month) values ('2026-11-01')`); await q(`insert into shortlist (month, app_id, votes, reached_at) values ('2026-11-01', $1, 7, now())`, [app]);
    const p = await open(c, '/admin'); await p.getByRole('button', { name: 'App of the month (1)' }).tap();
    expect(await p.getByRole('button', { name: /^Announce/ }).isDisabled()).toBe(true);
    for (const [l, n] of [['Creativity', 8], ['Idea', 9], ['Useful', 7], ['Well made', 6]]) await p.getByLabel(`${l} for Live App`).fill(String(n));
    await p.getByRole('button', { name: 'Save scores' }).tap(); await says(p, 'Scores saved.'); await says(p, /75 out of 100/);
    p.on('dialog', (d) => d.accept()); await p.getByRole('button', { name: 'Announce Live App' }).tap(); await says(p, 'Announced: Live App.');
    await p.goto(BASE); await p.reload(); await says(p, /App of the month, November 2026/);
    expect((await fetch(`${BASE}/embed/${slug}/month-winner`)).status).toBe(200); expect((await fetch(`${BASE}/share/badge/${slug}/month-winner`)).status).toBe(200);
    await q(`delete from months`); await c.close();
  });
  it('adds spotted apps from a file, and hides claim and remove behind the i', async () => {
    const a = await admin(), c = await as(a, 'Pixel 7'), p = await open(c, '/admin'), pic = `data:image/png;base64,${(await png(300, 300)).toString('base64')}`;
    const one = { name: 'Found App', url: 'https://found.example.com', source: 'https://news.example.com/x', tagline: 'Something we came across', story: 'A small app that somebody made for their island.', category: 'tools', builder_name: 'Some Builder', logo: pic };
    await p.getByRole('button', { name: /^Spotted/ }).tap();
    await p.getByLabel('Add apps from a file').setInputFiles({ name: 'apps.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify([one, one, { ...one, url: 'https://b.example.com', logo: 'nope' }])) });
    await says(p, 'Added 1. They are in “To check”.'); await says(p, 'Found App: already here'); await says(p, 'Found App: picture missing');
    await p.getByRole('button', { name: /^To check/ }).tap(); await p.getByLabel(/I opened it/).check(); await p.getByRole('button', { name: 'Approve and go live' }).tap(); await says(p, 'Found App is live.');
    const g = await as(null, 'iPhone 14'), s = await open(g, '/apps/found-app'); await says(s, 'What it is'); expect(await s.getByText('Why I built this').count()).toBe(0); expect(await s.getByText('Take it down', { exact: true }).count()).toBe(0);
    const i = s.getByRole('button', { name: 'Spotted. About this listing' }); await i.focus(); await s.keyboard.press('Enter'); await says(s, /didn’t post it here/); expect(await s.getByRole('link', { name: 'Where we found it' }).getAttribute('href')).toBe('https://news.example.com/x');
    await s.getByRole('button', { name: 'Take it down' }).tap(); await s.getByRole('button', { name: 'Ask to take it down' }).tap(); await says(s, /We’ll take it down/); await g.close();
    const u = await user('claimer'), b = await as(u, 'Pixel 7'), m = await open(b, '/apps/found-app'); await m.getByRole('button', { name: /^Spotted/ }).tap(); await m.getByRole('button', { name: 'This is mine' }).tap();
    await m.getByLabel(/How can we tell/).fill('I will message you from its Instagram.'); await m.getByLabel(/^I built this/).check(); await m.getByRole('button', { name: 'Send claim' }).tap(); await says(m, /We’ll check, then email you/);
    p.on('dialog', (d) => d.accept()); await p.reload(); await p.getByRole('button', { name: 'Reports (1)' }).waitFor(); await p.getByRole('button', { name: 'Spotted (1)' }).tap(); await p.getByRole('button', { name: 'Yes, it’s theirs' }).tap(); await says(p, 'Found App is theirs now.');
    await m.reload(); await says(m, 'Why I built this'); expect(await m.getByRole('button', { name: /^Spotted/ }).count()).toBe(0);
    await m.goto(BASE + '/account'); await says(m, 'Found App'); await b.close(); await c.close(); await q(`delete from apps where name = 'Found App'`);
  }, 90000);
  it('keeps ads hidden from visitors while in beta, and lets an admin try one from form to page', async () => {
    const a = await admin(), c = await as(a, 'Pixel 7'), guest = await as(null), g = await guest.newPage();
    expect((await g.goto(BASE + '/advertise'))!.status()).toBe(404); await g.goto(BASE); expect(await g.getByRole('link', { name: 'Advertise' }).count()).toBe(0);
    const p = await open(c, '/advertise'); await p.getByLabel('Business name').fill('Test Shop'); await p.getByLabel(/^Your line/).fill('We sell test things'); await p.getByLabel('Link').fill('example.com');
    await p.getByRole('button', { name: 'Send for approval' }).tap(); await says(p, /add a logo/);
    await p.getByTestId('ad-logo').setInputFiles({ name: 'l.png', mimeType: 'image/png', buffer: await png(600, 600) }); await p.locator('aside img').waitFor();
    await p.getByRole('button', { name: 'Send for approval' }).tap(); await says(p, 'Got it.');
    await p.goto(BASE + '/admin'); await p.getByRole('button', { name: 'Ads (beta) (1)' }).tap(); await p.getByRole('button', { name: 'Approve', exact: true }).tap(); await says(p, 'Approved.');
    await g.reload(); expect(await g.getByText('Test Shop').count()).toBe(0);
    p.on('dialog', (d) => d.accept()); await p.getByRole('button', { name: 'Turn ads on' }).tap(); await says(p, 'Ads are on.');
    await g.reload(); await g.reload(); await says(g, 'Test Shop'); expect(await g.locator('aside a').getAttribute('rel')).toContain('sponsored'); expect((await g.goto(BASE + '/advertise'))!.status()).toBe(200);
    await p.getByRole('button', { name: 'Turn ads off' }).tap(); await says(p, 'Ads are off.'); await c.close(); await guest.close();
  });
  it('keeps the admin page shut to guests and normal users', async () => {
    expect((await fetch(BASE + '/admin')).status).toBe(404);
    const c = await as(await user()), p = await c.newPage(); expect((await p.goto(BASE + '/admin'))!.status()).toBe(404);
    expect(await p.content()).not.toContain('To check'); expect((await c.request.post(BASE + '/api/revalidate', { headers: { origin: BASE } })).status()).toBe(403); await c.close();
  });
  it('refuses bad uploads and requests from other sites', async () => {
    const c = await as(await user()), send = (data: Buffer, origin = BASE) => c.request.post(`${BASE}/api/upload?kind=shot`, { data, headers: { origin } });
    expect((await send(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).status()).toBe(415);
    expect((await send(Buffer.alloc(4_100_000))).status()).toBe(413); expect((await send(await png(), 'https://evil.example')).status()).toBe(403);
    expect((await fetch(`${BASE}/api/upload?kind=shot`, { method: 'POST', headers: { origin: BASE }, body: 'x' })).status).toBe(401);
    expect((await c.request.post(`${BASE}/api/account/delete`, { headers: { origin: 'https://evil.example' } })).status()).toBe(403); await c.close();
  });
  it('never sends people to another site after sign-in', async () => {
    for (const next of ['//evil.example', '/\\evil.example', 'https://evil.example', '/%2Fevil.example']) {
      const r = await fetch(`${BASE}/auth/callback?next=${encodeURIComponent(next)}`, { redirect: 'manual' });
      expect(new URL(r.headers.get('location')!).origin).toBe(BASE);
    }
  });
});

describe('every page', () => {
  it('fits a small phone, has one main heading, no errors, and names every control', async () => {
    const c = await as(null); await q(`select private.sync_public($1)`, [app]);
    for (const path of ['/', '/ranking', '/atolls', '/atolls/hdh', '/ranking/tools', `/apps/${slug}`, '/builders/test-builder', '/submit', '/account', '/about', '/rules', '/privacy', '/terms', '/contact']) {
      const p = await c.newPage(); const errs: string[] = []; p.on('pageerror', (e) => errs.push(String(e)));
      await p.setViewportSize({ width: 340, height: 700 }); const r = await p.goto(BASE + path, { waitUntil: 'networkidle' }); expect(r!.status(), path).toBe(200);
      const x = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, title: document.title,
        unnamed: [...document.querySelectorAll('button,a,input:not([hidden]),textarea,select')].filter((e) => !(e.textContent?.trim() || e.getAttribute('aria-label') || (e as HTMLInputElement).labels?.length)).length }));
      expect(x, path).toMatchObject({ wide: 0, h1: 1, unnamed: 0 }); expect(errs, path).toEqual([]); await p.close();
    }
    await c.close();
  });
  it('lights up an atoll when an app comes from there, with its own share picture', async () => {
    await q(`update apps set island = 'HDh. Kulhudhuffushi' where id = $1`, [app]);
    const c = await as(null), p = await open(c, '/atolls/hdh'); for (let i = 0; i < 20 && !(await p.getByText('Haa Dhaalu built 1 app.').count()); i++) { await p.waitForTimeout(2000); await p.reload(); }
    await says(p, 'Haa Dhaalu built 1 app.'); await says(p, 'Live App');
    expect((await fetch(`${BASE}/atolls/nope`)).status).toBe(404); expect((await fetch(`${BASE}/share/atoll/nope`)).status).toBe(404);
    const r = await fetch(`${BASE}/share/atoll/hdh`); expect(r.headers.get('content-type')).toBe('image/jpeg'); await c.close();
  }, 60000);
  it('shows a friendly page for a wrong address', async () => { const r = await fetch(BASE + '/apps/nope'); expect(r.status).toBe(404); expect(await r.text()).toContain('Not on our machine either'); expect(await (await fetch(BASE + '/nope')).text()).toContain('Not on our machine either'); expect((await fetch(BASE + '/dv')).status).toBe(404); expect((await fetch(BASE + '/kon-app-eh')).status).toBe(404); });
});
