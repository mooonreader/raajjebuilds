'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { SITE_URL } from '@/lib/env';
import { date, fill } from '@/lib/i18n';
import { call, supabase } from '@/lib/supabase-browser';
import type { MyApp } from '@/lib/types';
import { BadgeLid } from './badge';
import { CopyButton, Modal, useSite } from './providers';

type Mine = { talent: boolean; handle: string | null; votes: number; apps: MyApp[] };
export function Account() {
  const { t, lang, me, ready, signIn, toast } = useSite(), s = t.account;
  const [d, setD] = useState<Mine | null>(null);
  const [email, setEmail] = useState('');
  const [adult, setAdult] = useState(false);
  const [ask, setAsk] = useState<{ app?: MyApp } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setD(await call<Mine>('my_account')); setEmail((await (await supabase()).auth.getSession()).data.session?.user.email ?? ''); } catch { toast(t.errors.offline); }
  }, [t, toast]);
  useEffect(() => { if (me) load(); }, [me, load]);

  if (!ready || (me && !d)) return <p role="status">{t.loading}</p>;
  if (!me || !d) return <><h1 className="text-5xl">{s.title}</h1><button type="button" className="btn btn-ink mt-6" onClick={() => signIn()}>{t.nav.signIn}</button></>;

  const talent = async (on: boolean) => {
    try { const r = await call('set_talent', { p_on: on, p_is_18: adult }); if (r.ok) setD({ ...d, talent: on }); } catch { toast(t.errors.offline); }
  };
  const remove = async () => {
    setBusy(true);
    try {
      const r = await fetch(`/api/account/delete${ask?.app ? `?app=${ask.app.id}` : ''}`, { method: 'POST' });
      if (!r.ok) throw new Error();
      if (ask?.app) { setAsk(null); await load(); } else { toast(s.deleted); setTimeout(() => { location.href = '/'; }, 1500); }
    } catch { toast(t.errors.offline); }
    setBusy(false);
  };
  return (
    <>
      <h1 className="text-5xl md:text-7xl">{s.title}</h1>
      <p className="mt-4">{s.signedIn} <strong>{email}</strong>. <span className="text-mute">{s.onlyYou}</span></p>
      <button type="button" className="link min-h-11 font-semibold" onClick={async () => { await (await supabase()).auth.signOut({ scope: 'local' }); location.href = '/'; }}>{s.signOut}</button>

      <h2 className="mt-10 text-3xl">{s.apps}</h2>
      {!d.apps.length && <div className="mt-4"><p>{s.noApps}</p><Link className="btn btn-ink mt-4" href="/submit">{t.nav.launch}</Link></div>}
      <ul className="mt-4">{d.apps.map((a) => {
        const st = a.live ? s.status.live : fill(s.status[a.status], { date: a.launch_week ? date(a.launch_week, lang) : '' });
        return (
          <li key={a.id} className="border-t-2 border-ink py-5">
            <div className="flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/img/${a.logo}`} alt="" className="size-16 rounded-[22%] border-2 border-ink object-cover" />
              <div className="min-w-0"><h3 className="text-xl">{a.name}</h3><p className="font-semibold">{st}</p>{a.status === 'rejected' && a.reject_reason && <p className="mt-1">{a.reject_reason}</p>}</div>
            </div>
            <p className="mt-2 flex flex-wrap gap-x-6 font-semibold">
              {a.live && <Link className="link flex min-h-11 items-center" href={`/apps/${a.slug}`}>{s.view}</Link>}
              {['pending', 'rejected'].includes(a.status) && <a className="link flex min-h-11 items-center" href={`/submit?edit=${a.id}`}>{s.edit}</a>}
              <button type="button" className="link min-h-11 text-red" onClick={() => setAsk({ app: a })}>{s.delete}</button>
            </p>
            {a.live && a.badges.length > 0 && (
              <details className="mt-1"><summary className="min-h-11 font-semibold">{s.getBadge}</summary>
                <ul className="mt-2 flex flex-col gap-5">{a.badges.map((b) => {
                  const label = b.kind === 'island' ? b.label! : t.badges.names[b.kind];
                  const code = `<a href="${SITE_URL}/apps/${a.slug}"><img src="${SITE_URL}/embed/${a.slug}/${b.kind}" alt="${a.name.replace(/[&"<>]/g, '')}: ${label.replace(/[&"<>]/g, '')} on RaajjeBuilds" width="220" height="64"></a>`;
                  return (
                    <li key={b.kind} className="flex flex-wrap items-center gap-4">
                      <BadgeLid kind={b.kind} className="size-20" /><strong className="grow">{label}</strong>
                      <a className="btn btn-ink" href={`/share/badge/${a.slug}/${b.kind}`} download={`raajjebuilds-${a.slug}-${b.kind}.png`}>{t.badges.download}</a>
                      <CopyButton text={code} label={t.badges.copy} done={t.badges.copied} />
                    </li>
                  );
                })}</ul>
              </details>
            )}
          </li>
        );
      })}</ul>

      <section className="mt-12 border-t-2 border-ink pt-6">
        <label className="flex items-start gap-3 text-lg font-bold"><input type="checkbox" className="mt-1 size-6 shrink-0 accent-green" checked={d.talent} disabled={!d.talent && !adult} onChange={(e) => talent(e.target.checked)} />{s.talent}</label>
        <p className="mt-2 max-w-prose">{s.talentBody}</p>
        {!d.talent && <label className="mt-2 flex min-h-11 items-center gap-3"><input type="checkbox" className="size-6 accent-green" checked={adult} onChange={(e) => setAdult(e.target.checked)} />{s.talent18}</label>}
      </section>
      <section className="mt-12 border-t-2 border-ink pt-6"><h2 className="text-2xl">{s.danger}</h2><p className="mt-2">{s.dangerBody}</p><button type="button" className="btn btn-line mt-4 text-red" onClick={() => setAsk({})}>{s.danger}</button></section>
      {ask && (
        <Modal onClose={() => setAsk(null)} label={s.delete}>
          <h2 className="text-2xl">{ask.app ? fill(s.deleteApp, { app: ask.app.name }) : s.danger}</h2>{!ask.app && <p className="mt-3">{s.dangerBody}</p>}
          <button type="button" className="btn mt-5 w-full bg-red text-white" disabled={busy} onClick={remove}>{ask.app ? s.delete : s.dangerConfirm}</button>
        </Modal>
      )}
    </>
  );
}
