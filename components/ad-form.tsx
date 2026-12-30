'use client';
import { useState } from 'react';
import { call } from '@/lib/supabase-browser';
import { uploadImage } from '@/lib/image-client';
import { AdSpot } from './ad';
import { useSite } from './providers';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Indian/Maldives' }).format(new Date());
const good = (u: string) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.'); } catch { return false; } };

export function AdForm({ beta }: { beta: boolean }) {
  const { t, me, ready, signIn } = useSite(), s = t.ads;
  const [f, setF] = useState({ spot: 'list', business: '', line: '', url: '', logo: '', start_on: today(), weeks: '1' });
  const [err, setErr] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((o) => ({ ...o, [k]: e.target.value }));
  const pick = async (file?: File) => {
    if (!file) return;
    setErr(''); setState('busy');
    try { const logo = await uploadImage(file, 'logo'); setF((o) => ({ ...o, logo })); } catch (e) { setErr(e instanceof Error && e.message === 'type' ? t.submit.imgType : t.submit.imgFail); }
    setState('idle');
  };
  const send = async () => {
    const url = /^[a-z][a-z0-9+.-]*:/i.test(f.url.trim()) ? f.url.trim() : `https://${f.url.trim()}`;
    if (f.business.trim().length < 2 || f.line.trim().length < 5 || !good(url) || !f.logo || !f.start_on) { setErr(s.need); return; }
    setErr(''); setState('busy');
    try { const r = await call('submit_ad', { p: { ...f, url } }); if (r.ok) { setState('done'); scrollTo(0, 0); return; } setErr(t.errors[r.error ?? ''] ?? t.errors.invalid); } catch { setErr(t.errors.offline); }
    setState('idle');
  };
  if (state === 'done') return <div role="status"><h1 className="text-5xl">{s.doneTitle}</h1><p className="mt-4 max-w-md text-lg">{s.done}</p></div>;
  const text = (k: 'business' | 'line' | 'url', label: string, max: number, hint?: string) => <label className="block text-lg font-bold">{label}{hint && <span className="hint block font-normal">{hint}</span>}<input className="field mt-2 font-normal" maxLength={max} value={f[k]} onChange={set(k)} {...(k === 'url' && { inputMode: 'url' as const, autoCapitalize: 'none', placeholder: 'https://' })} /></label>;
  return (
    <>
      <h1 className="text-5xl md:text-7xl">{s.title}</h1>
      <p className="mt-4 max-w-md text-lg">{s.body}</p>
      {beta && <p className="mt-4 font-semibold">{s.beta}</p>}
      {!ready ? <p className="mt-10" role="status">{t.loading}</p> : !me ? <div className="mt-8"><p className="font-semibold">{s.signIn}</p><button type="button" className="btn btn-ink mt-4" onClick={() => signIn()}>{t.nav.signIn}</button></div> : (
        <form noValidate className="mt-10 flex flex-col gap-8" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <fieldset><legend className="text-lg font-bold">{s.spot}</legend>
            {([['list', s.list, s.listHint], ['app', s.app, s.appHint]] as const).map(([v, l, h]) => <label key={v} className="mt-2 flex min-h-11 items-start gap-3"><input type="radio" name="spot" value={v} checked={f.spot === v} onChange={set('spot')} className="mt-0.5 size-6 accent-green" /><span><strong className="block">{l}</strong>{h}</span></label>)}
          </fieldset>
          {text('business', s.business, 40)}{text('line', s.line, 80, s.lineHint)}{text('url', s.url, 500)}
          <label className="block text-lg font-bold">{s.logo}<input type="file" accept="image/*" data-testid="ad-logo" className="mt-2 block w-full text-base font-normal" onChange={(e) => pick(e.target.files?.[0])} /></label>
          <div className="flex flex-wrap gap-5">
            <label className="block text-lg font-bold">{s.start}<input type="date" className="field mt-2 font-normal" min={today()} value={f.start_on} onChange={set('start_on')} /></label>
            <label className="block text-lg font-bold">{s.weeks}<select className="field mt-2 font-normal" value={f.weeks} onChange={set('weeks')}>{[1, 2, 4, 8, 12].map((n) => <option key={n}>{n}</option>)}</select></label>
          </div>
          <div><p className="mb-2 text-lg font-bold">{s.preview}</p><AdSpot t={t} ad={{ business: f.business || s.business, line: f.line || s.line, url: '', logo: f.logo }} /></div>
          {err && <p className="bad" role="alert">{err}</p>}
          <button className="btn btn-ink min-h-14 text-xl" disabled={state === 'busy'}>{s.send}</button>
        </form>
      )}
    </>
  );
}
