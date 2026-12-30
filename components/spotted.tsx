'use client';
import { useState } from 'react';
import { fill } from '@/lib/i18n';
import { call, type Result } from '@/lib/supabase-browser';
import { Modal, useSite } from './providers';

/** A small tag with an i. Everything about where the listing came from, claiming it and removing it sits behind the i. */
export function Spotted({ app }: { app: { id: string; name: string; builder: string; source: string | null } }) {
  const { t, me, signIn, toast } = useSite(), s = t.spotted;
  const [view, setView] = useState<'' | 'info' | 'claim' | 'remove'>(''), [busy, setBusy] = useState(false);
  const words = { app: app.name, builder: app.builder };
  const title = view === 'claim' ? fill(s.claimTitle, words) : view === 'remove' ? fill(s.removeTitle, words) : s.title;
  const send = async (fn: string, args: Record<string, unknown>, done: string) => {
    setBusy(true);
    try { const r = await call<Result>(fn, args); toast(r.ok ? done : t.errors[r.error ?? ''] ?? t.errors.offline); if (r.ok) setView(''); } catch { toast(t.errors.offline); }
    setBusy(false);
  };
  return (
    <>
      <button type="button" onClick={() => setView('info')} aria-label={`${s.tag}. ${s.info}`} className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm text-mute hover:text-ink">
        {s.tag}<svg viewBox="0 0 16 16" className="size-4" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M7.1 6.9h1.8v4.9H7.1zM7.1 4.1h1.8v1.7H7.1z" fill="currentColor" /></svg>
      </button>
      {view && (
        <Modal label={title} onClose={() => setView('')}>
          <h2 className="text-2xl">{title}</h2>
          {view === 'info' && <>
            <p className="mt-3">{fill(s.body, words)}</p>
            {app.source && <p className="mt-2"><a className="link" href={app.source} target="_blank" rel="noopener noreferrer nofollow">{s.found}</a></p>}
            <p className="mt-5 flex flex-wrap gap-3"><button type="button" className="btn btn-ink" onClick={() => { if (me) setView('claim'); else { setView(''); toast(s.claimSignIn); signIn(); } }}>{s.claim}</button><button type="button" className="btn btn-line" onClick={() => setView('remove')}>{s.remove}</button></p>
          </>}
          {view === 'claim' && <form className="mt-3 flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); send('claim_app', { p_app: app.id, p_proof: new FormData(e.currentTarget).get('proof') }, s.sent); }}>
            <p>{s.claimBody}</p>
            <label className="font-semibold">{s.proof}<span className="hint block font-normal">{s.proofHint}</span><textarea name="proof" rows={3} required minLength={10} maxLength={1000} className="field mt-1 font-normal" /></label>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" required className="size-6 shrink-0 accent-green" />{s.permission}</label>
            <button className="btn btn-hot" disabled={busy}>{s.send}</button>
          </form>}
          {view === 'remove' && <form className="mt-3 flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); send('report_app', { p_app: app.id, p_reason: 'remove', p_details: new FormData(e.currentTarget).get('why') }, s.removed); }}>
            <p>{s.removeBody}</p>
            <label className="font-semibold">{s.why}<textarea name="why" rows={2} maxLength={1000} className="field mt-1 font-normal" /></label>
            <button className="btn btn-ink" disabled={busy}>{s.removeSend}</button>
          </form>}
        </Modal>
      )}
    </>
  );
}
