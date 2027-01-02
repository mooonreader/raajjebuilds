'use client';
import { useCallback, useEffect, useState } from 'react';
import { call } from '@/lib/supabase-browser';

type N = { name: string; n: number };
type Stats = {
  since: string | null; now: number; people: number; new: number; people_before: number | null; visits: number; views: number; left: number; secs: number | null; accounts: number; votes: number; sent: number;
  chart: { at: string | number; n: number }[]; hours: { at: number; n: number }[]; steps: Record<'app' | 'opened' | 'vote' | 'ask' | 'signin' | 'voted', number>;
  sources: N[] | null; devices: N[] | null; countries: N[] | null; shares: N[] | null; pages: (N & { secs: number })[] | null; apps: { name: string; slug: string; views: number; opens: number; votes: number }[] | null;
};
const RANGES: [number, string][] = [[1, 'Today'], [7, '7 days'], [30, '30 days'], [90, '90 days']];
const num = (n: number) => n.toLocaleString('en-GB');
const time = (s: number | null) => !s ? '0s' : s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
const pct = (n: number, of: number) => of ? `${Math.round((100 * n) / of)}%` : '0%';
const day = (d: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d));
const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;
const place = (c: string) => { try { return c ? new Intl.DisplayNames('en', { type: 'region' }).of(c) ?? c : 'Unknown'; } catch { return c; } };
const PAGES: Record<string, string> = { '/': 'Home', '/ranking': 'All apps', '/atolls': 'Atoll map', '/about': 'About', '/submit': 'Add your app', '/account': 'My account' };

export function Visitors() {
  const [days, setDays] = useState(7), [s, setS] = useState<Stats | null>(null), [fail, setFail] = useState(false);
  const load = useCallback(async () => { setFail(false); try { setS(await call<Stats>('admin_visits', { p_days: days })); } catch { setFail(true); } }, [days]);
  useEffect(() => { load(); }, [load]);
  if (fail) return <><p>Couldn’t load visitor numbers.</p><button type="button" className="btn btn-ink mt-4" onClick={load}>Try again</button></>;
  if (!s) return <p role="status">Loading…</p>;
  const diff = s.people_before ? Math.round((100 * (s.people - s.people_before)) / s.people_before) : null;
  const tiles: [string, string, string][] = [
    ['Visitors', num(s.people), diff === null ? `${num(s.new)} here for the first time` : `${diff >= 0 ? 'up' : 'down'} ${Math.abs(diff)}% on the ${days === 1 ? 'day' : `${days} days`} before`],
    ['Came back', num(s.people - s.new), 'had been here before'],
    ['Visits', num(s.visits), `${(s.visits ? s.views / s.visits : 0).toFixed(1)} pages each`],
    ['Typical time', time(s.secs), 'on screen per visit'],
    ['Left right away', pct(s.left, s.visits), 'saw one page, pressed nothing'],
    ['New accounts', num(s.accounts), `${num(s.votes)} votes, ${num(s.sent)} apps sent in`],
  ];
  const steps: [string, number][] = [['Visited', s.visits], ['Looked at an app’s page', s.steps.app], ['Opened the app itself', s.steps.opened], ['Pressed vote', s.steps.vote], ['Were asked to sign in', s.steps.ask], ['Went to sign in', s.steps.signin], ['Vote counted', s.steps.voted]];
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Period">
        {RANGES.map(([n, l]) => <button key={n} type="button" className="tab" aria-pressed={days === n} onClick={() => setDays(n)}>{l}</button>)}
        <button type="button" className="link min-h-11 px-2" onClick={load}>Refresh</button>
        <p className="num ms-auto font-semibold" role="status">{num(s.now)} on the site now</p>
      </div>
      <p className="hint mt-3">{s.since ? `Counting since ${day(new Date(new Date(s.since).getTime() + 5 * 36e5).toISOString())}. ` : 'No visits counted yet. '}Days and hours are Maldives time. Devices where an admin has signed in don’t count.</p>
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 md:grid-cols-3">{tiles.map(([l, v, h]) => <div key={l} className="border-t border-line pt-3"><dt className="font-semibold">{l}</dt><dd className="display num mt-1 text-3xl md:text-4xl">{v}</dd><dd className="hint mt-1">{h}</dd></div>)}</dl>
      {days === 1 ? <Columns title="Visits by hour today" unit="visit" data={s.chart.map((c) => [hour(+c.at), c.n])} /> : <Columns title="Visitors each day" unit="visitor" data={s.chart.map((c) => [day(String(c.at)), c.n])} />}
      <div className="grid gap-x-12 md:grid-cols-2">
        <Bars title="What people do" note="Share of all visits" rows={steps.map(([l, n]) => [l, n, pct(n, s.visits)])} max={s.visits} />
        <Bars title="Where they come from" note="Visits" rows={(s.sources ?? []).map((x) => [x.name, x.n, pct(x.n, s.visits)])} />
        <Bars title="Devices" note="Visits" rows={(s.devices ?? []).map((x) => [x.name, x.n, pct(x.n, s.visits)])} />
        <Bars title="Countries" note="Visits" rows={(s.countries ?? []).map((x) => [place(x.name), x.n, pct(x.n, s.visits)])} />
        <Bars title="Most viewed pages" note="Views, and average time on screen" rows={(s.pages ?? []).map((x) => [PAGES[x.name] ?? x.name, x.n, time(x.secs)])} />
        <Bars title="Share buttons pressed" note="Presses" rows={(s.shares ?? []).map((x) => [x.name, x.n, ''])} />
      </div>
      {days > 1 && <Columns title="Busiest hours" unit="visit" data={s.hours.map((h) => [hour(h.at), h.n])} />}
      <section className="mt-10">
        <h2 className="text-2xl">Apps</h2><p className="hint mt-1">“Opened” is how often people went on to the app itself.</p>
        <table className="num mt-3 w-full text-start"><thead><tr className="text-start">{['App', 'Views', 'Opened', 'Votes'].map((h, i) => <th key={h} className={`whitespace-nowrap py-2 font-semibold ${i ? 'ps-3 text-end' : 'text-start'}`}>{h}</th>)}</tr></thead>
          <tbody>{(s.apps ?? []).map((a) => <tr key={a.slug} className="border-t border-line"><td><a className="link inline-flex min-h-11 items-center" href={`/apps/${a.slug}`}>{a.name}</a></td>{[a.views, a.opens, a.votes].map((n, i) => <td key={i} className="ps-3 text-end">{num(n)}</td>)}</tr>)}</tbody></table>
      </section>
    </div>
  );
}

/** One measure over time. Hover, tap or tab to a column to read it. */
function Columns({ title, unit, data }: { title: string; unit: string; data: [string, number][] }) {
  const [on, setOn] = useState<number | null>(null);
  const top = Math.max(...data.map((d) => d[1]), 1), best = data.findIndex((d) => d[1] === top), i = on !== null && data[on] ? on : best;
  const say = ([l, n]: [string, number]) => `${l}: ${num(n)} ${n === 1 ? unit : `${unit}s`}`;
  const mid = Math.floor(data.length / 2);
  return (
    <section className="mt-10">
      <h2 className="text-2xl">{title}</h2>
      <p className="num mt-1" aria-live="polite">{i < 0 ? 'Nothing yet' : `${say(data[i])}${on === null ? ' (the most)' : ''}`}</p>
      <div className="mt-3 flex h-40 items-stretch border-b border-mute" onMouseLeave={() => setOn(null)}>
        {data.map((d, k) => <button key={d[0]} type="button" tabIndex={d[1] ? 0 : -1} aria-label={say(d)} className="flex min-w-0 flex-1 items-end px-px" onMouseEnter={() => setOn(k)} onFocus={() => setOn(k)} onClick={() => setOn(k)}>
          <span className={`mx-auto block w-full max-w-10 rounded-t ${k === on ? 'bg-ink' : 'bg-hot'}`} style={{ height: d[1] ? `max(3px, ${(100 * d[1]) / top}%)` : 0 }} />
        </button>)}
      </div>
      <p className="hint num mt-1 flex justify-between"><span>{data[0]?.[0]}</span><span>{data[mid]?.[0]}</span><span>{data.at(-1)?.[0]}</span></p>
    </section>
  );
}

function Bars({ title, note, rows, max }: { title: string; note: string; rows: [string, number, string][]; max?: number }) {
  const top = Math.max(max ?? 0, ...rows.map((r) => r[1]), 1);
  return (
    <section className="mt-10">
      <h2 className="text-2xl">{title}</h2><p className="hint mt-1">{note}</p>
      {rows.length ? <ul className="mt-3 flex flex-col gap-3">{rows.map(([l, n, side]) => (
        <li key={l}><p className="num flex gap-3"><span className="min-w-0 flex-1">{l}</span><strong>{num(n)}</strong>{side && <span className="w-16 text-end text-mute">{side}</span>}</p>
          <div className="mt-1 h-2 rounded-e bg-wash" aria-hidden="true"><div className="h-full rounded-e bg-hot" style={{ width: `${(100 * n) / top}%` }} /></div></li>
      ))}</ul> : <p className="mt-3">Nothing yet.</p>}
    </section>
  );
}
