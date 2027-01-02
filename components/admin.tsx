'use client';
import { useCallback, useEffect, useState } from 'react';
import { call, type Result } from '@/lib/supabase-browser';
import { uploadImage } from '@/lib/image-client';
import { AdSpot } from './ad';
import { CATEGORIES, type Ad, type ContactBy, type State } from '@/lib/types';
import { Modal, useSite } from './providers';
import { Visitors } from './visitors';

type A = { id: string; owner_id: string; slug: string | null; name: string; url: string; tagline: string; story: string; category: string; logo: string; screenshots: string[]; builder_name: string; socials: Record<string, string>; island: string | null; status: string; reject_reason: string | null; vote_count: number; created_at: string; email: string; live: boolean; phone: string | null; contact_by: ContactBy[] | null; owner_blocked: boolean; spotted: boolean; claimed_at: string | null; source_url: string | null };
type Claim = { id: number; app: string; slug: string; url: string; source: string | null; email: string; proof: string; created_at: string };
const free = (a: A) => a.spotted && !a.claimed_at;
type Row = { id: number; app_id: string; app: string; slug: string; created_at: string };
type Data = { state: State; apps: A[]; reports: (Row & { reason: string; details: string | null })[]; flags: (Row & { kind: string; detail: string })[]; blocked: { user_id: string; email: string; reason: string | null }[]; months: Month[]; ads: AdRow[]; counts: Record<string, number> };
type AdRow = Ad & { id: string; email: string; spot: string; start_on: string; weeks: number; status: string; running: boolean };
type Month = { month: string; announced_at: string | null; winner: string | null; apps: ({ app_id: string; name: string; slug: string; url: string; votes: number; live: boolean; total: number | null; rank: number } & Record<Score, number | null>)[] };
type Score = 'creativity' | 'idea' | 'useful' | 'made';
const SCORES: [Score, string][] = [['creativity', 'Creativity'], ['idea', 'Idea'], ['useful', 'Useful'], ['made', 'Well made']];
type Voter = { user_id: string; email: string; at: string; account_created_at: string; total_votes: number };

const ERR: Record<string, string> = { owner_blocked: 'This person is blocked. Unblock them first.', not_yourself: 'You can’t block yourself.', invalid: 'A field is too long, too short or has a bad link.', score: 'Each score is a whole number from 0 to 10.', unscored: 'Score every app first.', changed: 'The order just changed. Look again, then announce.', not_allowed: 'That isn’t possible for this app.' };
const when = (s: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Indian/Maldives' }).format(new Date(s));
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
  const { t, toast } = useSite();
  const [d, setD] = useState<Data | null>(null);
  const [fail, setFail] = useState(false);
  const [tab, setTab] = useState('To check');
  const [edit, setEdit] = useState<A | null>(null);
  const [voters, setVoters] = useState<{ name: string; list: Voter[] } | null>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const load = useCallback(async () => { try { const [x, y] = await Promise.all([call<Data>('admin_overview'), call<Claim[]>('admin_claims')]); setD(x); setClaims(y); setFail(false); } catch { setFail(true); } }, []);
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
  const tabs: [string, number | null][] = [['To check', pending.length], ['Visitors', null], ['All apps', d.apps.length], ['Spotted', claims.length], ['Reports', d.reports.length], ['Suspicious votes', d.flags.length], ['Blocked', d.blocked.length], ['App of the month', d.months.filter((m) => !m.announced_at && m.apps.length).length], ['Ads (beta)', d.ads.filter((x) => x.status === 'pending').length], ['Settings', null], ['Export', null]];
  return (
    <div className="wrap py-8">
      <h1 className="text-4xl">Admin</h1>
      <p className="num mt-2">{d.counts.users} {d.counts.users === 1 ? 'account' : 'accounts'}, {d.counts.votes} votes ({d.counts.votes_today} in 24 hours), {d.state.live_apps} live {d.state.live_apps === 1 ? 'app' : 'apps'}{d.counts.errors_today > 0 && <strong className="text-red">, {d.counts.errors_today} errors in 24 hours</strong>}</p>
      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Admin sections">{tabs.map(([n, c]) => <button key={n} type="button" aria-pressed={tab === n} onClick={() => setTab(n)} className="tab">{n}{c !== null && ` (${c})`}</button>)}</nav>
      <div className="mt-6">
        {tab === 'To check' && (pending.length ? pending.map((a) => <Review key={a.id} a={a} run={run} onEdit={() => setEdit(a)} />) : <p>Nothing to check. New apps show up here.</p>)}
        {tab === 'Visitors' && <Visitors />}
        {tab === 'All apps' && d.apps.map((a) => (
          <div key={a.id} className="border-t border-line py-4">
            <p><strong>{a.name}</strong> by {a.builder_name} ({free(a) ? 'spotted' : a.email})</p>
            <Reach a={a} />
            <p className="num">{a.live ? 'live' : a.status}, {a.vote_count} votes</p>
            <p className="flex flex-wrap gap-x-5 font-semibold">
              {a.live && <a className="link min-h-11" href={`/apps/${a.slug}`}>View</a>}
              <button className="link min-h-11" onClick={() => setEdit(a)}>Edit</button>
              <button className="link min-h-11" onClick={() => openVoters(a.id, a.name)}>Votes</button>
              {a.status === 'approved' && <button className="link min-h-11" onClick={() => run('admin_review', { p_id: a.id, p_action: 'hide' }, 'Hidden.')}>Hide</button>}
              {a.status === 'hidden' && <button className="link min-h-11" onClick={() => run('admin_review', { p_id: a.id, p_action: 'approve' }, 'Showing again.')}>Show again</button>}
              {free(a) && <button className="link min-h-11 text-red" onClick={async () => { if (!window.confirm(`Delete ${a.name} and its pictures for good?`)) return; const r = await fetch(`/api/account/delete?app=${a.id}`, { method: 'POST' }).catch(() => null); toast(r?.ok ? 'Deleted.' : 'Didn’t work. Only the admin account that added it can delete it.'); load(); }}>Delete</button>}
              {!a.owner_blocked && !free(a) && <button className="link min-h-11 text-red" onClick={() => block(a.owner_id, a.builder_name)}>Block builder</button>}
            </p>
          </div>
        ))}
        {tab === 'Spotted' && <>
          <p className="max-w-prose">Apps the team found. Claims from builders show up here. An app can’t win app of the month until it’s claimed.</p>
          <SpotFile done={load} />
          {claims.map((c) => <Item key={c.id} title={`${c.email} says ${c.app} is theirs`} body={c.proof} at={c.created_at}><a className="link min-h-11" href={`/apps/${c.slug}`}>View</a><a className="link min-h-11" href={c.source ?? c.url} target="_blank" rel="noopener noreferrer nofollow">Where we found it</a><a className="link min-h-11" href={`mailto:${c.email}`}>Email them</a><button className="link min-h-11" onClick={() => { if (window.confirm(`Hand ${c.app} to ${c.email}? Only do this once you’re sure it’s theirs.`)) run('admin_claim', { p_id: c.id, p_yes: true }, `${c.app} is theirs now.`); }}>Yes, it’s theirs</button><button className="link min-h-11 text-red" onClick={() => run('admin_claim', { p_id: c.id, p_yes: false }, 'Claim closed.')}>Not theirs</button></Item>)}
          {!claims.length && <p className="mt-6">No claims waiting.</p>}
        </>}
        {tab === 'Reports' && (d.reports.length ? d.reports.map((r) => <Item key={r.id} title={`${r.app}: ${r.reason === 'remove' ? 'asks to take it down' : r.reason}`} body={r.details} at={r.created_at}><a className="link min-h-11" href={`/apps/${r.slug}`}>View app</a><button className="link min-h-11" onClick={() => run('admin_review', { p_id: r.app_id, p_action: 'hide' }, 'Hidden.')}>Hide app</button><button className="link min-h-11" onClick={() => run('admin_resolve', { p_kind: 'report', p_id: r.id }, 'Done.')}>Mark as dealt with</button></Item>) : <p>No open reports.</p>)}
        {tab === 'Suspicious votes' && (d.flags.length ? d.flags.map((f) => <Item key={f.id} title={`${f.app}: ${f.kind === 'spike' ? 'sudden jump' : 'many new accounts'}`} body={`${f.detail}. This can be normal after a popular video. Look at the votes before acting.`} at={f.created_at}><button className="link min-h-11" onClick={() => openVoters(f.app_id, f.app)}>See votes</button><button className="link min-h-11" onClick={() => run('admin_resolve', { p_kind: 'flag', p_id: f.id }, 'Done.')}>Looks fine</button></Item>) : <p>Nothing suspicious.</p>)}
        {tab === 'App of the month' && (d.months.length ? d.months.map((m) => <MonthBoard key={m.month} m={m} run={run} />) : <p>When a month ends, its ten most voted apps show up here for you to score.</p>)}
        {tab === 'Ads (beta)' && <>
          <p className="max-w-prose">{d.state.ads_on ? 'Ads are on. Visitors can see them and send new ones.' : 'Ads are off. Visitors see nothing about them. You can try the form and approve a test here.'}</p>
          <p className="mt-4 flex flex-wrap gap-3"><a className="btn btn-line" href="/advertise">Open the ad form</a><button type="button" className="btn btn-line" onClick={() => { if (d.state.ads_on || window.confirm('Turn ads on for everyone? The free Vercel plan doesn’t allow ads, so move to Vercel Pro (about $20 a month) first.')) run('admin_settings', { p_ads: !d.state.ads_on }, d.state.ads_on ? 'Ads are off.' : 'Ads are on.'); }}>{d.state.ads_on ? 'Turn ads off' : 'Turn ads on'}</button></p>
          {d.ads.map((x) => <div key={x.id} className="mt-8"><AdSpot ad={x} t={t} /><p className="mt-2">{x.email}. {x.spot === 'list' ? 'App list' : 'App pages'}, {x.weeks} {x.weeks === 1 ? 'week' : 'weeks'} from {x.start_on}. <strong>{x.running ? 'running' : x.status}</strong></p>
            <p className="flex gap-x-5 font-semibold">{x.status !== 'approved' && <button className="link min-h-11" onClick={() => run('admin_ad', { p_id: x.id, p_action: 'approve' }, 'Approved.')}>Approve</button>}{x.status === 'pending' && <button className="link min-h-11" onClick={() => run('admin_ad', { p_id: x.id, p_action: 'reject' }, 'Rejected.')}>Reject</button>}{x.status === 'approved' && <button className="link min-h-11" onClick={() => run('admin_ad', { p_id: x.id, p_action: 'stop' }, 'Stopped.')}>Stop</button>}</p></div>)}
        </>}
        {tab === 'Blocked' && (d.blocked.length ? d.blocked.map((b) => <Item key={b.user_id} title={b.email} body={b.reason}><button className="link min-h-11" onClick={() => run('admin_block', { p_user: b.user_id, p_on: false }, 'Unblocked.')}>Unblock</button></Item>) : <p>Nobody is blocked.</p>)}
        {tab === 'Settings' && (
          <form className="flex max-w-md flex-col gap-5" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run('admin_settings', { p_open: f.get('open') === 'on' }, 'Saved.'); }}>
            <label className="flex items-center gap-3"><input type="checkbox" name="open" defaultChecked={d.state.submissions_open} className="size-6 accent-green" />Accept new apps</label>
            <button className="btn btn-ink">Save</button>
          </form>
        )}
        {tab === 'Export' && <div className="flex flex-col items-start gap-3"><p className="max-w-prose">These files can hold emails, phone numbers and other private details. Keep them safe and delete them when you’re done.</p>{['apps', 'votes'].map((x) => <button key={x} className="btn btn-line" onClick={async () => { try { csv(x, await call<Record<string, unknown>[]>('admin_export', { p_what: x })); } catch { toast('Export didn’t work.'); } }}>Download {x}</button>)}</div>}
      </div>
      {edit && <Edit a={edit} onClose={() => setEdit(null)} save={async (p) => { if (await run('admin_edit_app', { p_id: edit.id, p }, 'Saved.')) setEdit(null); }} />}
      {voters && <Modal label="Votes" onClose={() => setVoters(null)}><h2 className="text-2xl">Votes for {voters.name}</h2><ul className="mt-3 max-h-[60dvh] overflow-y-auto">{voters.list.map((v) => <li key={v.user_id} className="border-t border-line py-2 text-[.9375rem]"><strong>{v.email}</strong><br />Voted {when(v.at)}. Account made {when(v.account_created_at)}. {v.total_votes} votes in total. <button className="link text-red" onClick={() => block(v.user_id, v.email)}>Block</button></li>)}{!voters.list.length && <li>No votes yet.</li>}</ul></Modal>}
    </div>
  );
}

function MonthBoard({ m, run }: { m: Month; run: (f: string, p: Record<string, unknown>, m: string) => Promise<boolean> }) {
  const name = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(m.month));
  const live = m.apps.filter((a) => a.live), ready = live.length > 0 && live.every((a) => a.total !== null), top = live[0];
  return (
    <section className="mb-10">
      <h2 className="text-2xl">{name}</h2>
      <p className="max-w-prose">{m.announced_at ? `Announced: ${m.winner}.` : m.apps.length ? 'Give each app four scores from 0 to 10 and save. Votes chose this list, your scores choose the winner. Only you see this until you announce.' : 'No votes this month, so there is nothing to score.'}</p>
      {m.apps.map((a) => (
        <form key={a.app_id} className="border-t border-line py-4" onSubmit={(e) => { e.preventDefault(); run('admin_month', { p_month: m.month, p_action: 'score', p_app: a.app_id, p_scores: Object.fromEntries(new FormData(e.currentTarget)) }, 'Scores saved.'); }}>
          <p><strong>{a.name}</strong>{!a.live && ' (hidden, can’t win)'}, <span className="num">{a.votes} {a.votes === 1 ? 'vote' : 'votes'}{a.total !== null && `, ${a.total} out of 100`}</span> <a className="link" href={a.url} target="_blank" rel="noopener noreferrer nofollow">Open app</a></p>
          <div className="mt-2 flex flex-wrap items-end gap-3">
            {SCORES.map(([k, l]) => <label key={k} className="w-24 text-[.9375rem] font-semibold">{l}<input name={k} type="number" inputMode="numeric" min={0} max={10} step={1} required disabled={!!m.announced_at} defaultValue={a[k] ?? ''} className="field" aria-label={`${l} for ${a.name}`} /></label>)}
            {!m.announced_at && <button className="btn btn-line">Save scores</button>}
          </div>
        </form>
      ))}
      {!m.announced_at && m.apps.length > 0 && <p className="mt-4 flex flex-wrap gap-3">
        <button type="button" className="btn btn-ink" disabled={!ready} onClick={() => { if (window.confirm(`Announce ${top.name} as app of the month for ${name}? This shows on the site and can’t be changed.`)) run('admin_month', { p_month: m.month, p_action: 'announce', p_app: top.app_id }, `${top.name} is announced.`); }}>{ready ? `Announce ${top.name}` : 'Announce (score every app first)'}</button>
        <button type="button" className="btn btn-line" onClick={() => run('admin_month', { p_month: m.month, p_action: 'recount' }, 'Counted again.')}>Count votes again</button>
      </p>}
    </section>
  );
}

function Item({ title, body, at, children }: { title: string; body?: string | null; at?: string; children: React.ReactNode }) {
  return <div className="border-t border-line py-4"><p className="font-bold">{title}</p>{body && <p className="max-w-prose whitespace-pre-line">{body}</p>}{at && <p className="hint">{when(at)}</p>}<p className="mt-1 flex flex-wrap gap-x-5 font-semibold">{children}</p></div>;
}

function Reach({ a }: { a: A }) {
  const { t } = useSite();
  if (free(a)) return null;
  return a.phone ? <p><a className="link num" href={`tel:${a.phone}`}>{a.phone}</a>. Prefers <strong>{a.contact_by?.map((k) => t.submit.ways[k]).join(', ')}</strong>.</p> : <p>No number. <a className="link" href={`mailto:${a.email}`}>Email them</a> instead.</p>;
}

function Review({ a, run, onEdit }: { a: A; run: (f: string, p: Record<string, unknown>, m: string) => Promise<boolean>; onEdit: () => void }) {
  const [safe, setSafe] = useState(false);
  const [why, setWhy] = useState('');
  const warn = linkWarnings(a.url), host = new URL(a.url).hostname;
  return (
    <article className="mb-8 rounded-xl border border-line bg-white p-5">
      <div className="flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/img/${a.logo}`} alt="" className="size-20 rounded-[22%] border-2 border-ink object-cover" /><div className="min-w-0"><h2 className="text-2xl">{a.name}</h2><p>{a.tagline}</p></div></div>
      <p className="mt-3">By <strong>{a.builder_name}</strong> ({free(a) ? 'spotted by us' : a.email}){a.island && `, ${a.island}`}. {a.category}. Sent {when(a.created_at)}.</p>
      <Reach a={a} />
      {free(a) && a.source_url && <p className="mt-1">Found at <a className="link" href={a.source_url} target="_blank" rel="noopener noreferrer nofollow">{a.source_url}</a></p>}
      <p className="mt-3 max-w-prose whitespace-pre-line">{a.story}</p>
      <div className="mt-4 flex gap-3 overflow-x-auto">{a.screenshots.map((s) => <a key={s} href={`/img/${s}`} target="_blank" className="shrink-0">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`/img/${s}`} alt="Screenshot" className="h-56 w-auto border border-ink" /></a>)}</div>
      {Object.entries(a.socials).map(([k, v]) => <p key={k} className="mt-1">{k}: <a className="link" href={v} target="_blank" rel="noopener noreferrer nofollow">{v}</a></p>)}
      <div className="mt-5 bg-wash p-4">
        <p className="font-bold">1. Check the link</p>
        <p><a className="link font-semibold" href={a.url} target="_blank" rel="noopener noreferrer nofollow">{a.url}</a></p>
        {warn.map((w) => <p key={w} className="bad">{w}</p>)}
        <p className="flex flex-wrap gap-x-5"><a className="link min-h-11" target="_blank" rel="noopener noreferrer" href={`https://transparencyreport.google.com/safe-browsing/search?url=${encodeURIComponent(host)}`}>Google safety check</a><a className="link min-h-11" target="_blank" rel="noopener noreferrer" href={`https://www.virustotal.com/gui/domain/${encodeURIComponent(host)}`}>VirusTotal check</a></p>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-6 accent-green" checked={safe} onChange={(e) => setSafe(e.target.checked)} />I opened it. It works, it’s safe, and it matches the description.</label>
        <p className="mt-4 font-bold">2. Put it on the site</p>
        <p className="mt-4 flex flex-wrap gap-3"><button className="btn btn-green" disabled={!safe} onClick={() => run('admin_review', { p_id: a.id, p_action: 'approve' }, `${a.name} is live.`)}>Approve and go live</button><button className="btn btn-line" onClick={onEdit}>Edit first</button></p>
        {!free(a) && <><p className="mt-5 font-bold">Or send it back</p>
        <input className="field mt-1" value={why} maxLength={500} onChange={(e) => setWhy(e.target.value)} placeholder="What should they fix? They will see this." /><button className="btn btn-line mt-3" disabled={why.trim().length < 5} onClick={() => run('admin_review', { p_id: a.id, p_action: 'reject', p_reason: why }, 'Sent back.')}>Reject with this reason</button></>}
        {free(a) && <button className="link mt-3 min-h-11" onClick={() => run('admin_review', { p_id: a.id, p_action: 'reject', p_reason: 'Not right for the site' }, 'Skipped.')}>Skip this one</button>}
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
        <button className="btn btn-ink">Save</button>
      </form>
    </Modal>
  );
}

type Found = { name: string; url: string; source: string; tagline: string; story: string; category: string; builder_name: string; island?: string; socials?: Record<string, string>; logo: string; screenshots?: string[] };
/** Adds a list of found apps in one go. Pictures travel inside the file as data: addresses and go through the same checks as any upload. */
function SpotFile({ done }: { done: () => Promise<void> }) {
  const [log, setLog] = useState<string[]>([]), [busy, setBusy] = useState(false);
  const send = async (f: File) => {
    setBusy(true); setLog([]); let ok = 0; const say = (s: string) => setLog((l) => [...l, s]);
    try {
      const pic = async (u: string, kind: 'logo' | 'shot') => { if (!u.startsWith('data:image/')) throw new Error('picture missing'); const [h, b] = u.split(','); return uploadImage(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], kind, { type: h.slice(5).split(';')[0] }), kind); };
      for (const a of JSON.parse(await f.text()) as Found[]) try {
        const logo = await pic(a.logo, 'logo'), screenshots: string[] = []; for (const s of a.screenshots ?? []) screenshots.push(await pic(s, 'shot'));
        const r = await call<Result>('admin_spot', { p: { ...a, logo, screenshots } });
        if (r.ok) ok++; else say(`${a.name}: ${r.error === 'duplicate' ? 'already here' : r.error}`);
      } catch (e) { say(`${a.name}: ${e instanceof Error ? e.message : 'failed'}`); }
      say(`Added ${ok}. They are in “To check”.`);
    } catch { say('That file can’t be read.'); }
    await done(); setBusy(false);
  };
  return <div className="mt-5"><label className="btn btn-line">{busy ? 'Adding…' : 'Add apps from a file'}<input type="file" accept="application/json,.json" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) send(f); }} /></label><div role="status">{log.map((l) => <p key={l}>{l}</p>)}</div></div>;
}

function csv(name: string, rows: Record<string, unknown>[]) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  // A leading ' stops spreadsheets running text that looks like a formula.
  const cell = (v: unknown) => { let s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\n')], { type: 'text/csv' }));
  a.download = `raajjebuilds-${name}-${new Date().toISOString().slice(0, 10)}.csv`; a.click(); URL.revokeObjectURL(a.href);
}
