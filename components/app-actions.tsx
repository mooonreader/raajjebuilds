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
      {to.map(([n, h]) => <a key={n} href={h} data-count={`share:${n}`} target={h.startsWith('http') ? '_blank' : undefined} rel="noopener noreferrer" className="btn btn-line min-h-11 px-4">{n}</a>)}
      <span data-count="share:Copy link"><CopyButton text={url} label={t.app.copyLink} done={t.login.copied} className="btn btn-line min-h-11 px-4" /></span>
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
