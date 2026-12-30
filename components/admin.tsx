'use client';
import { useCallback, useEffect, useState } from 'react';
import { call, type Result } from '@/lib/supabase-browser';
import { CATEGORIES, type State } from '@/lib/types';
import { Modal, useSite } from './providers';

type A = { id: string; owner_id: string; slug: string | null; name: string; url: string; tagline: string; story: string; category: string; logo: string; screenshots: string[]; builder_name: string; socials: Record<string, string>; island: string | null; status: string; reject_reason: string | null; launch_week: string | null; first50_no: number | null; vote_count: number; created_at: string; email: string; live: boolean; talent: boolean; owner_blocked: boolean };
type Row = { id: number; app_id: string; app: string; slug: string; created_at: string };
type Data = { state: State; this_week: string; apps: A[]; reports: (Row & { reason: string; details: string | null })[]; flags: (Row & { kind: string; detail: string })[]; nominations: { id: number; builder_name: string; link: string | null; why: string; is_self: boolean; created_at: string }[]; blocked: { user_id: string; email: string; reason: string | null }[]; closed_weeks: string[]; counts: Record<string, number> };
type Voter = { user_id: string; email: string; at: string; account_created_at: string; total_votes: number };

const ERR: Record<string, string> = { pick_a_friday: 'Pick a Friday.', week_passed: 'That Friday is too early.', owner_blocked: 'This person is blocked. Unblock them first.', already_has_votes: 'This app already has votes, so its week can’t change.', already_started: 'Voting has started, so the first week can’t change.', not_yourself: 'You can’t block yourself.', invalid: 'A field is too long, too short or has a bad link.', not_allowed: 'That isn’t possible for this app.' };
const when = (s: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Indian/Maldives' }).format(new Date(s));
const day = (s: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(s));
const plus = (d: string, n: number) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const SHORT = /(^|\.)(bit\.ly|t\.co|tinyurl\.com|goo\.gl|is\.gd|cutt\.ly|rb\.gy|shorturl\.at|ow\.ly)$/i;

function linkWarnings(url: string) {
  const u = new URL(url), w: string[] = [];
  if (u.protocol === 'http:') w.push('Not secure (http)');
  if (SHORT.test(u.hostname)) w.push('Short link that hides the real address');
  if (u.hostname.includes('xn--')) w.push('Look-alike letters in the address');
  if (/^[\d.]+$/.test(u.hostname)) w.push('A number instead of a name');
  if (/\.(apk|exe|dmg|zip|msi)$/i.test(u.pathname)) w.push('Downloads a file straight away');
  if (/(login|verify|wallet|bank|bml|mib|gift|prize)/i.test(u.hostname)) w.push('Name looks like a bank, login or prize site. Check carefully');
  return w;
}

export function Admin() {
  const { toast } = useSite();
  const [d, setD] = useState<Data | null>(null);
  const [fail, setFail] = useState(false);
  const [tab, setTab] = useState('To check');
  const [edit, setEdit] = useState<A | null>(null);
  const [voters, setVoters] = useState<{ name: string; list: Voter[] } | null>(null);
  const load = useCallback(async () => { try { setD(await call<Data>('admin_overview')); setFail(false); } catch { setFail(true); } }, []);
  useEffect(() => { load(); }, [load]);
  const run = async (fn: string, args: Record<string, unknown>, done: string) => {
    try {
      const r = await call<Result>(fn, args);
      if (!r.ok) { toast(ERR[r.error ?? ''] ?? `Didn’t work: ${r.error}`); return false; }
      await fetch('/api/revalidate', { method: 'POST' }); await load(); toast(done); return true;
    } catch { toast('Didn’t work. Check your connection.'); return false; }
  };
  const openVoters = async (id: string, name: string) => { try { setVoters({ name, list: await call<Voter[]>('admin_votes', { p_app: id }) }); } catch { toast('Couldn’t load votes.'); } };
  const block = (id: string, who: string) => { const why = window.prompt(`Block ${who}? This hides their apps and removes their votes. Type the reason:`); if (why) run('admin_block', { p_user: id, p_on: true, p_reason: why }, 'Blocked.'); };

  if (fail) return <div className="wrap py-16"><p>Couldn’t load.</p><button className="btn btn-ink mt-4" onClick={load}>Try again</button></div>;
  if (!d) return <p className="wrap py-16" role="status">Loading…</p>;
  const pending = d.apps.filter((a) => a.status === 'pending');
  const tabs: [string, number | null][] = [['To check', pending.length], ['All apps', d.apps.length], ['Reports', d.reports.length], ['Suspicious votes', d.flags.length], ['Nominations', d.nominations.length], ['Blocked', d.blocked.length], ['Settings', null], ['Export', null]];
  return (
    <div className="wrap py-8">
      <h1 className="text-4xl">Admin</h1>
      <p className="num mt-2">{d.counts.users} {d.counts.users === 1 ? 'account' : 'accounts'}, {d.counts.votes} votes ({d.counts.votes_today} in 24 hours), {d.state.first50}/50 First 50 places taken{d.counts.errors_today > 0 && <strong className="text-red">, {d.counts.errors_today} errors in 24 hours</strong>}</p>
      <nav className="mt-6 flex gap-2 overflow-x-auto pb-2" aria-label="Admin sections">{tabs.map(([n, c]) => <button key={n} type="button" aria-pressed={tab === n} onClick={() => setTab(n)} className="min-h-11 shrink-0 rounded border-2 border-ink px-4 font-semibold aria-pressed:bg-ink aria-pressed:text-white">{n}{c !== null && ` (${c})`}</button>)}</nav>
      <div className="mt-6">
        {tab === 'To check' && (pending.length ? pending.map((a) => <Review key={a.id} a={a} d={d} run={run} onEdit={() => setEdit(a)} />) : <p>Nothing to check. New apps show up here.</p>)}
        {tab === 'All apps' && d.apps.map((a) => (
          <div key={a.id} className="border-t border-line py-4">
            <p><strong>{a.name}</strong> by {a.builder_name} ({a.email}){a.talent && ', open to offers'}</p>
            <p className="num">{a.live ? 'live' : a.status}{a.launch_week && `, week of ${day(a.launch_week)}`}, {a.vote_count} votes{a.first50_no && `, First 50 #${a.first50_no}`}</p>
            <p className="flex flex-wrap gap-x-5 font-semibold">
              {a.live && <a className="link min-h-11" href={`/apps/${a.slug}`}>View</a>}
              <button className="link min-h-11" onClick={() => setEdit(a)}>Edit</button>
              <button className="link min-h-11" onClick={() => openVoters(a.id, a.name)}>Votes</button>
              {a.status === 'approved' && <button className="link min-h-11" onClick={() => run('admin_review', { p_id: a.id, p_action: 'hide' }, 'Hidden.')}>Hide</button>}
              {a.status === 'hidden' && <button className="link min-h-11" onClick={() => run('admin_review', { p_id: a.id, p_action: 'approve' }, 'Showing again.')}>Show again</button>}
              {!a.owner_blocked && <button className="link min-h-11 text-red" onClick={() => block(a.owner_id, a.builder_name)}>Block builder</button>}
            </p>
          </div>
        ))}
        {tab === 'Reports' && (d.reports.length ? d.reports.map((r) => <Item key={r.id} title={`${r.app}: ${r.reason}`} body={r.details} at={r.created_at}><a className="link min-h-11" href={`/apps/${r.slug}`}>View app</a><button className="link min-h-11" onClick={() => run('admin_review', { p_id: r.app_id, p_action: 'hide' }, 'Hidden.')}>Hide app</button><button className="link min-h-11" onClick={() => run('admin_resolve', { p_kind: 'report', p_id: r.id }, 'Done.')}>Mark as dealt with</button></Item>) : <p>No open reports.</p>)}
        {tab === 'Suspicious votes' && (d.flags.length ? d.flags.map((f) => <Item key={f.id} title={`${f.app}: ${f.kind === 'spike' ? 'sudden jump' : 'many new accounts'}`} body={`${f.detail}. This can be normal after a popular video. Look at the votes before acting.`} at={f.created_at}><button className="link min-h-11" onClick={() => openVoters(f.app_id, f.app)}>See votes</button><button className="link min-h-11" onClick={() => run('admin_resolve', { p_kind: 'flag', p_id: f.id }, 'Done.')}>Looks fine</button></Item>) : <p>Nothing suspicious.</p>)}
        {tab === 'Nominations' && (d.nominations.length ? d.nominations.map((n) => <Item key={n.id} title={n.builder_name + (n.is_self ? ' (themselves)' : '')} body={n.why} at={n.created_at}>{n.link && <a className="link min-h-11" href={n.link} target="_blank" rel="noopener noreferrer nofollow">Open link</a>}<button className="link min-h-11 text-red" onClick={() => run('admin_resolve', { p_kind: 'nomination', p_id: n.id }, 'Deleted.')}>Delete</button></Item>) : <p>No nominations yet.</p>)}
        {tab === 'Blocked' && (d.blocked.length ? d.blocked.map((b) => <Item key={b.user_id} title={b.email} body={b.reason}><button className="link min-h-11" onClick={() => run('admin_block', { p_user: b.user_id, p_on: false }, 'Unblocked.')}>Unblock</button></Item>) : <p>Nobody is blocked.</p>)}
        {tab === 'Settings' && (
          <form className="flex max-w-md flex-col gap-5" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run('admin_settings', { p_first_week: f.get('first'), p_new_year: f.get('ny') === 'on', p_open: f.get('open') === 'on' }, 'Saved.'); }}>
            <label className="font-bold">First voting week (a Friday)<input className="field mt-1" type="date" name="first" defaultValue={d.state.first_week} /></label>
            <label className="flex items-center gap-3"><input type="checkbox" name="ny" defaultChecked={d.state.new_year} className="size-6 accent-green" />Show the New Year greeting</label>
            <label className="flex items-center gap-3"><input type="checkbox" name="open" defaultChecked={d.state.submissions_open} className="size-6 accent-green" />Accept new apps</label>
            <button className="btn btn-ink">Save</button>
          </form>
        )}
        {tab === 'Export' && <div className="flex flex-col items-start gap-3"><p className="max-w-prose">These files can hold emails and other private details. Keep them safe and delete them when you’re done.</p>{['apps', 'votes', 'results', 'nominations', 'talent'].map((x) => <button key={x} className="btn btn-line" onClick={async () => { try { csv(x, await call<Record<string, unknown>[]>('admin_export', { p_what: x })); } catch { toast('Export didn’t work.'); } }}>Download {x}</button>)}</div>}
      </div>
      {edit && <Edit a={edit} onClose={() => setEdit(null)} save={async (p) => { if (await run('admin_edit_app', { p_id: edit.id, p }, 'Saved.')) setEdit(null); }} />}
      {voters && <Modal label="Votes" onClose={() => setVoters(null)}><h2 className="text-2xl">Votes for {voters.name}</h2><ul className="mt-3 max-h-[60dvh] overflow-y-auto">{voters.list.map((v) => <li key={v.user_id} className="border-t border-line py-2 text-[.9375rem]"><strong>{v.email}</strong><br />Voted {when(v.at)}. Account made {when(v.account_created_at)}. {v.total_votes} votes in total. <button className="link text-red" onClick={() => block(v.user_id, v.email)}>Block</button></li>)}{!voters.list.length && <li>No votes yet.</li>}</ul></Modal>}
    </div>
  );
}

function Item({ title, body, at, children }: { title: string; body?: string | null; at?: string; children: React.ReactNode }) {
  return <div className="border-t border-line py-4"><p className="font-bold">{title}</p>{body && <p className="max-w-prose whitespace-pre-line">{body}</p>}{at && <p className="hint">{when(at)}</p>}<p className="mt-1 flex flex-wrap gap-x-5 font-semibold">{children}</p></div>;
}

function Review({ a, d, run, onEdit }: { a: A; d: Data; run: (f: string, p: Record<string, unknown>, m: string) => Promise<boolean>; onEdit: () => void }) {
  const first = d.state.first_week > d.this_week ? d.state.first_week : plus(d.this_week, 7);
  const weeks = [...(d.this_week >= d.state.first_week ? [d.this_week] : []), ...[0, 1, 2, 3].map((n) => plus(first, n * 7))];
  const [week, setWeek] = useState(first);
  const [safe, setSafe] = useState(false);
  const [why, setWhy] = useState('');
  const warn = linkWarnings(a.url), host = new URL(a.url).hostname;
  return (
    <article className="mb-8 border-2 border-ink p-5">
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/img/${a.logo}`} alt="" className="size-20 rounded-[22%] border-2 border-ink object-cover" /><div className="min-w-0"><h2 className="text-2xl">{a.name}</h2><p>{a.tagline}</p></div></div>
      <p className="mt-3">By <strong>{a.builder_name}</strong> ({a.email}){a.island && `, ${a.island}`}. {a.category}. Sent {when(a.created_at)}.</p>
      <p className="mt-3 max-w-prose whitespace-pre-line">{a.story}</p>
      <div className="mt-4 flex gap-3 overflow-x-auto">{a.screenshots.map((s) => <a key={s} href={`/img/${s}`} target="_blank" className="shrink-0">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/img/${s}`} alt="Screenshot" className="h-56 w-auto border border-ink" /></a>)}</div>
      {Object.entries(a.socials).map(([k, v]) => <p key={k} className="mt-1">{k}: <a className="link" href={v} target="_blank" rel="noopener noreferrer nofollow">{v}</a></p>)}
      <div className="mt-5 bg-wash p-4">
        <p className="font-bold">1. Check the link</p>
        <p><a className="link font-semibold" href={a.url} target="_blank" rel="noopener noreferrer nofollow">{a.url}</a></p>
        {warn.map((w) => <p key={w} className="bad">{w}</p>)}
        <p className="flex flex-wrap gap-x-5"><a className="link min-h-11" target="_blank" rel="noopener noreferrer" href={`https://transparencyreport.google.com/safe-browsing/search?url=${encodeURIComponent(host)}`}>Google safety check</a><a className="link min-h-11" target="_blank" rel="noopener noreferrer" href={`https://www.virustotal.com/gui/domain/${encodeURIComponent(host)}`}>VirusTotal check</a></p>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-6 accent-green" checked={safe} onChange={(e) => setSafe(e.target.checked)} />I opened it. It works, it’s safe, and it matches the description.</label>
        <p className="mt-4 font-bold">2. Choose the launch week</p>
        <select className="field mt-1 max-w-xs" value={week} onChange={(e) => setWeek(e.target.value)}>{weeks.map((w) => <option key={w} value={w}>{day(w)}{w === d.this_week ? ' (live right now)' : ''}</option>)}</select>
        <p className="mt-4 flex flex-wrap gap-3"><button className="btn bg-green text-white" disabled={!safe} onClick={() => run('admin_review', { p_id: a.id, p_action: 'approve', p_week: week }, `${a.name} is approved.`)}>Approve</button><button className="btn btn-line" onClick={onEdit}>Edit first</button></p>
        <p className="mt-5 font-bold">Or send it back</p>
        <input className="field mt-1" value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} placeholder="What should they fix? They will see this." /><button className="btn btn-line mt-3" disabled={why.trim().length < 5} onClick={() => run('admin_review', { p_id: a.id, p_action: 'reject', p_reason: why }, 'Sent back.')}>Reject with this reason</button>
      </div>
    </article>
  );
}

function Edit({ a, onClose, save }: { a: A; onClose: () => void; save: (p: Record<string, unknown>) => void }) {
  const F = ({ n, l, v, max }: { n: string; l: string; v: string; max: number }) => <label className="font-semibold">{l}<input name={n} defaultValue={v} maxLength={max} className="field" /></label>;
  return (
    <Modal label="Edit app" onClose={onClose}>
      <h2 className="text-2xl">Edit {a.name}</h2>
      <form className="mt-4 flex max-h-[65dvh] flex-col gap-3 overflow-y-auto p-1" onSubmit={(e) => { e.preventDefault(); save(Object.fromEntries(new FormData(e.currentTarget))); }}>
        {F({ n: 'name', l: 'Name', v: a.name, max: 50 })}{F({ n: 'url', l: 'Link', v: a.url, max: 500 })}{F({ n: 'tagline', l: 'One line', v: a.tagline, max: 80 })}
        <label className="font-semibold">Story<textarea name="story" rows={5} defaultValue={a.story} maxLength={3000} className="field" /></label>
        <label className="font-semibold">Category<select name="category" defaultValue={a.category} className="field">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        {F({ n: 'builder_name', l: 'Builder', v: a.builder_name, max: 60 })}{F({ n: 'island', l: 'Island', v: a.island ?? '', max: 60 })}
        {a.launch_week && <label className="font-semibold">Launch week (a Friday)<input type="date" name="launch_week" defaultValue={a.launch_week} className="field" /></label>}
        <button className="btn btn-ink">Save</button>
      </form>
    </Modal>
  );
}

function csv(name: string, rows: Record<string, unknown>[]) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  // A leading ' stops spreadsheets running text that looks like a formula.
  const cell = (v: unknown) => { let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n')], { type: 'text/csv' }));
  a.download = `raajjebuilds-${name}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href);
}
