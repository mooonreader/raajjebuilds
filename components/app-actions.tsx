'use client';
import { useState } from 'react';
import { fill } from '@/lib/i18n';
import { call } from '@/lib/supabase-browser';
import { REPORT_REASONS } from '@/lib/types';
import { CopyButton, Modal, useSite } from './providers';

export function Share({ url, text }: { url: string; text: string }) {
  const { t } = useSite();
  const e = encodeURIComponent, both = e(`${text} ${url}`);
  const to: [string, string][] = [['WhatsApp', `https://wa.me/?text=${both}`], ['Viber', `viber://forward?text=${both}`], ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${e(url)}`], ['X', `https://x.com/intent/tweet?text=${e(text)}&url=${e(url)}`]];
  return (
    <div className="flex flex-wrap gap-2">
      {to.map(([n, h]) => <a key={n} href={h} target={h.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="btn btn-line min-h-11 px-4">{n}</a>)}
      <CopyButton text={url} label={t.app.copyLink} done={t.login.copied} className="btn btn-line min-h-11 px-4" />
    </div>
  );
}

export function Report({ app }: { app: { id: string; name: string } }) {
  const { t, toast } = useSite();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const title = fill(t.report.title, { app: app.name });
  return (
    <>
      <button type="button" className="link min-h-11 self-start text-mute" onClick={() => setOpen(true)}>{t.app.report}</button>
      {open && (
        <Modal onClose={() => setOpen(false)} label={title}>
          <h2 className="text-2xl">{title}</h2><p className="mt-2">{t.report.body}</p>
          <form className="mt-4 flex flex-col gap-1" onSubmit={async (e) => {
            e.preventDefault(); const d = new FormData(e.currentTarget); setBusy(true);
            try {
              const r = await call('report_app', { p_app: app.id, p_reason: d.get('reason'), p_details: d.get('details') });
              toast(r.ok ? t.report.done : t.errors[r.error ?? ''] ?? t.errors.offline); if (r.ok) setOpen(false);
            } catch { toast(t.errors.offline); }
            setBusy(false);
          }}>
            {REPORT_REASONS.map((r) => <label key={r} className="flex min-h-11 items-center gap-3"><input type="radio" name="reason" value={r} required className="size-5 accent-green" />{t.report.reasons[r]}</label>)}
            <label className="mt-2 block font-semibold">{t.report.details}<textarea name="details" rows={3} maxLength={1000} className="field mt-1" /></label>
            <button className="btn btn-ink mt-3" disabled={busy}>{t.report.send}</button>
          </form>
        </Modal>
      )}
    </>
  );
}

export function Nominate() {
  const { t } = useSite(), k = t.kon;
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [err, setErr] = useState('');
  if (state === 'done') return <p role="status" className="display text-3xl">{k.done}</p>;
  return (
    <form className="flex flex-col gap-5" onSubmit={async (e) => {
      e.preventDefault(); const d = new FormData(e.currentTarget); setState('busy'); setErr('');
      let link = String(d.get('link') ?? '').trim(); if (link && !/^[a-z][a-z0-9+.-]*:/i.test(link)) link = `https://${link}`;
      try {
        const r = await call('nominate', { p_name: d.get('name'), p_link: link, p_why: d.get('why'), p_self: d.get('self') === 'on' });
        if (r.ok) return setState('done'); setErr(t.errors[r.error ?? ''] ?? t.errors.offline);
      } catch { setErr(t.errors.offline); }
      setState('idle');
    }}>
      <label className="font-bold">{k.name}<input name="name" required minLength={2} maxLength={80} className="field mt-1" /></label>
      <label className="font-bold">{k.link}<input name="link" inputMode="url" autoCapitalize="none" maxLength={500} placeholder="https://" className="field mt-1" /></label>
      <label className="font-bold">{k.why}<textarea name="why" required minLength={10} maxLength={1000} rows={4} className="field mt-1" /></label>
      <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" name="self" className="size-6 accent-green" />{k.self}</label>
      <p className="text-[.9375rem]">{k.note}</p>
      {err && <p className="bad" role="alert">{err}</p>}
      <button className="btn btn-ink min-h-14 text-lg" disabled={state === 'busy'}>{k.send}</button>
    </form>
  );
}
