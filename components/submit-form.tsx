'use client';
import { burst } from '@/lib/fun';
import Link from 'next/link';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { call } from '@/lib/supabase-browser';
import { uploadImage } from '@/lib/image-client';
import { ISLANDS } from '@/lib/islands';
import { CATEGORIES, CONTACT_BY, SOCIALS, type ContactBy, type MyApp, type Socials } from '@/lib/types';
import { useSite } from './providers';

type Shot = { key: string; path?: string; error?: string; file?: File };
type Form = { name: string; url: string; tagline: string; story: string; category: string; builder_name: string; island: string; socials: Socials; phone: string; contact_by: ContactBy[]; permission: boolean; logo: Shot | null; shots: Shot[] };
const EMPTY: Form = { name: '', url: '', tagline: '', story: '', category: '', builder_name: '', island: '', socials: {}, phone: '', contact_by: [], permission: false, logo: null, shots: [] };
const DRAFT = 'rb-draft';
const fixUrl = (u: string) => { const s = u.trim(); return s && !/^[a-z][a-z0-9+.-]*:/i.test(s) ? `https://${s}` : s; };
const goodUrl = (u: string) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && x.hostname.includes('.') && !x.username; } catch { return false; } };
// The database has the final say. This only catches slips early: 7 digits is a Maldivian number, anything else needs its country code.
const goodPhone = (p: string) => { const x = p.replace('(0)', '').replace(/[\s().-]/g, '').replace(/^00/, '+'); return /^(\+?960)?[3679]\d{6}$/.test(x) || (/^\+[1-9]\d{7,14}$/.test(x) && !x.startsWith('+960')); };

export function SubmitForm() {
  const { t, me, ready, signIn } = useSite(), s = t.submit;
  const [f, setF] = useState<Form>(EMPTY);
  const [edit, setEdit] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [bad, setBad] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'done'>('idle');
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!ready) return;
    const id = new URLSearchParams(location.search).get('edit');
    if (id && me) {
      call<{ apps: MyApp[] }>('my_account').then(({ apps }) => {
        const a = apps.find((x) => x.id === id && ['pending', 'rejected'].includes(x.status));
        if (a) {
          setEdit(id);
          setF({ ...EMPTY, name: a.name, url: a.url, tagline: a.tagline, story: a.story, category: a.category, builder_name: a.builder_name, island: a.island ?? '', socials: a.socials, phone: a.phone ?? '', contact_by: a.contact_by ?? [], logo: { key: 'logo', path: a.logo }, shots: a.screenshots.map((p) => ({ key: p, path: p })) });
        }
        setLoaded(true);
      }).catch(() => setErr(t.errors.offline));
      return;
    }
    try { const d = localStorage.getItem(DRAFT); if (d) setF({ ...EMPTY, ...JSON.parse(d), permission: false }); } catch { /* no draft */ }
    setLoaded(true);
  }, [ready, me, t]);

  useEffect(() => {
    if (!loaded || edit || state === 'done') return;
    const id = setTimeout(() => {
      const keep = (x: Shot | null) => (x?.path ? { key: x.key, path: x.path } : null);
      try { localStorage.setItem(DRAFT, JSON.stringify({ ...f, logo: keep(f.logo), shots: f.shots.map(keep).filter(Boolean) })); } catch { /* storage full or blocked */ }
    }, 400);
    return () => clearTimeout(id);
  }, [f, loaded, edit, state]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => { setF((o) => ({ ...o, [k]: v })); setBad((b) => b.filter((x) => x !== k)); };
  const message = (e: unknown) => { const m = e instanceof Error ? e.message : ''; return m === 'type' ? s.imgType : m === 'limit' ? s.imgLimit : m === 'login' ? t.errors.login : s.imgFail; };

  const putLogo = async (file: File) => {
    const key = crypto.randomUUID(); set('logo', { key, file });
    const done = (x: Partial<Shot>) => setF((o) => (o.logo?.key === key ? { ...o, logo: { key, file, ...x } } : o));
    try { done({ path: await uploadImage(file, 'logo') }); } catch (e) { done({ error: message(e) }); }
  };
  const putShot = async (shot: Shot) => {
    const upd = (x: Partial<Shot>) => setF((o) => ({ ...o, shots: o.shots.map((y) => (y.key === shot.key ? { ...y, error: undefined, ...x } : y)) }));
    upd({});
    try { upd({ path: await uploadImage(shot.file!, 'shot') }); } catch (e) { upd({ error: message(e) }); }
  };
  const addShots = (files: File[]) => {
    const fresh = files.slice(0, 5 - f.shots.length).map((file) => ({ key: crypto.randomUUID(), file }));
    set('shots', [...f.shots, ...fresh]); fresh.forEach(putShot);
  };

  const submit = async () => {
    const url = fixUrl(f.url), len = (x: string) => x.trim().length;
    const wrong = [len(f.name) < 2 && 'name', !goodUrl(url) && 'url', len(f.tagline) < 5 && 'tagline', len(f.story) < 20 && 'story', !f.category && 'category',
      !f.logo?.path && 'logo', !f.shots.some((x) => x.path) && 'shots', len(f.builder_name) < 2 && 'builder', !goodPhone(f.phone) && 'phone', !f.contact_by.length && 'contact_by', !f.permission && 'permission'].filter(Boolean) as string[];
    setBad(wrong); setErr('');
    if (wrong.length) { form.current?.querySelector<HTMLElement>(`[data-f="${wrong[0]}"]`)?.focus(); return; }
    setState('sending');
    const socials = Object.fromEntries(Object.entries(f.socials).filter(([, v]) => v?.trim()).map(([k, v]) => [k, fixUrl(v)]));
    try {
      const r = await call('submit_app', { p: { name: f.name, url, tagline: f.tagline, story: f.story, category: f.category, builder_name: f.builder_name, island: f.island, socials, phone: f.phone, contact_by: f.contact_by, permission: true, logo: f.logo!.path, screenshots: f.shots.filter((x) => x.path).map((x) => x.path) }, p_id: edit });
      if (!r.ok) { setErr(s.need[r.error ?? ''] ?? t.errors[r.error ?? ''] ?? t.errors.invalid); setState('idle'); return; }
      localStorage.removeItem(DRAFT); setState('done'); scrollTo(0, 0);
    } catch { setErr(t.errors.offline); setState('idle'); }
  };

  if (state === 'done') return <div role="status" ref={(e) => { if (e) burst(e.querySelector('h1')!, 34); }}><h1 className="text-5xl">{s.doneTitle}</h1><p className="mt-4 max-w-md text-lg">{s.doneBody}</p><Link href="/account" className="btn btn-ink mt-8">{s.toAccount}</Link></div>;

  const need = (k: string) => bad.includes(k) && <p id={`e-${k}`} className="bad mt-1.5">{s.need[k]}</p>;
  const inputs = (k: string) => ({ id: k, 'data-f': k, 'aria-invalid': bad.includes(k) || undefined, 'aria-describedby': bad.includes(k) ? `e-${k}` : undefined, className: 'field mt-2' });
  const Label = ({ k, children, hint }: { k: string; children: ReactNode; hint?: string }) => <label htmlFor={k} className="block"><span className="text-lg font-bold">{children}</span>{hint && <span className="hint block">{hint}</span>}</label>;

  return (
    <>
      <h1 className="text-5xl md:text-7xl">{s.title}</h1>
      <p className="mt-4 max-w-md text-lg">{s.body}</p>
      {!ready || (me && !loaded) ? <p className="mt-10" role="status">{t.loading}</p> : !me ? (
        <div className="mt-8"><p className="font-semibold">{s.signIn}</p><button type="button" className="btn btn-ink mt-4 min-h-14 text-lg" onClick={() => signIn()}>{t.nav.signIn}</button></div>
      ) : me.blocked ? <p className="bad mt-8">{t.errors.blocked}</p> : (
        <form ref={form} noValidate className="mt-10 flex flex-col gap-8" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <div>{Label({ k: 'name', children: s.name })}<input {...inputs('name')} maxLength={50} value={f.name} onChange={(e) => set('name', e.target.value)} />{need('name')}</div>
          <div>{Label({ k: 'url', children: s.url, hint: s.urlHint })}<input {...inputs('url')} type="url" inputMode="url" autoCapitalize="none" maxLength={500} placeholder="https://" value={f.url} onChange={(e) => set('url', e.target.value)} onBlur={() => set('url', fixUrl(f.url))} />{need('url')}</div>
          <div>{Label({ k: 'tagline', children: s.tagline, hint: s.taglineHint })}<input {...inputs('tagline')} maxLength={80} value={f.tagline} onChange={(e) => set('tagline', e.target.value)} /><p className="hint num mt-1.5 text-end">{f.tagline.length}/80</p>{need('tagline')}</div>
          <div>{Label({ k: 'story', children: s.story, hint: s.storyHint })}<textarea {...inputs('story')} rows={6} maxLength={3000} value={f.story} onChange={(e) => set('story', e.target.value)} />{need('story')}</div>
          <div>{Label({ k: 'category', children: s.category })}<select {...inputs('category')} value={f.category} onChange={(e) => set('category', e.target.value)}><option value="">{s.choose}</option>{CATEGORIES.map((c) => <option key={c} value={c}>{t.categories[c]}</option>)}</select>{need('category')}</div>
          <fieldset><legend className="text-lg font-bold">{s.logo}</legend><p className="hint">{s.logoHint}</p>
            <div className="mt-2 flex items-center gap-4">
              {f.logo && <Pic shot={f.logo} className="size-24 rounded-[22%]" loading={s.uploading} />}
              <Pick label={f.logo ? s.change : s.add} name="logo" onFiles={(x) => putLogo(x[0])} />
            </div>
            {f.logo?.error && <p className="bad mt-1.5" role="alert">{f.logo.error} <button type="button" className="link" onClick={() => f.logo?.file && putLogo(f.logo.file)}>{s.retry}</button></p>}{need('logo')}
          </fieldset>
          <fieldset><legend className="text-lg font-bold">{s.shots}</legend><p className="hint">{s.shotsHint}</p>
            <div className="mt-2 flex flex-wrap items-start gap-3">
              {f.shots.map((x) => (
                <div key={x.key} className="w-28">
                  <Pic shot={x} className="h-44 w-28 rounded" loading={s.uploading} />
                  {x.error && <p className="bad mt-1" role="alert">{x.error} {x.file && <button type="button" className="link" onClick={() => putShot(x)}>{s.retry}</button>}</p>}
                  <button type="button" className="link min-h-11" onClick={() => set('shots', f.shots.filter((y) => y.key !== x.key))}>{s.remove}</button>
                </div>
              ))}
              {f.shots.length < 5 && <Pick label={s.add} name="shots" multiple onFiles={addShots} />}
            </div>{need('shots')}
          </fieldset>
          <div>{Label({ k: 'builder', children: s.builder, hint: s.builderHint })}<input {...inputs('builder')} autoComplete="name" maxLength={60} value={f.builder_name} onChange={(e) => { set('builder_name', e.target.value); setBad((b) => b.filter((x) => x !== 'builder')); }} />{need('builder')}</div>
          <div>{Label({ k: 'island', children: s.island, hint: s.islandHint })}<input {...inputs('island')} list="islands" maxLength={60} value={f.island} onChange={(e) => set('island', e.target.value)} /><datalist id="islands">{ISLANDS.map((i) => <option key={i} value={i} />)}</datalist></div>
          <details><summary className="min-h-11 text-lg font-bold">{s.social}</summary><div className="mt-2 grid gap-4 md:grid-cols-2">{SOCIALS.map((k) => <label key={k} className="block"><span className="font-semibold">{k === 'x' ? 'X' : k[0].toUpperCase() + k.slice(1)}</span><input className="field mt-1" type="url" inputMode="url" autoCapitalize="none" placeholder="https://" maxLength={300} value={f.socials[k] ?? ''} onChange={(e) => set('socials', { ...f.socials, [k]: e.target.value })} /></label>)}</div></details>
          <div>{Label({ k: 'phone', children: s.phone, hint: s.phoneHint })}<input {...inputs('phone')} type="tel" inputMode="tel" autoComplete="tel" maxLength={30} value={f.phone} onChange={(e) => set('phone', e.target.value)} />{need('phone')}</div>
          <fieldset aria-describedby={bad.includes('contact_by') ? 'e-contact_by' : undefined}><legend className="text-lg font-bold">{s.contactBy}</legend><p className="hint">{s.contactByHint}</p>
            <div className="mt-2 flex flex-wrap gap-x-6">{CONTACT_BY.map((k, i) => <label key={k} className="flex min-h-11 items-center gap-3 text-lg"><input type="checkbox" data-f={i ? undefined : 'contact_by'} className="size-6 shrink-0 accent-green" checked={f.contact_by.includes(k)} onChange={(e) => set('contact_by', e.target.checked ? [...f.contact_by, k] : f.contact_by.filter((x) => x !== k))} />{s.ways[k]}</label>)}</div>{need('contact_by')}
          </fieldset>
          <div><label className="flex min-h-11 items-start gap-3 text-lg"><input type="checkbox" data-f="permission" className="mt-1 size-6 shrink-0 accent-green" checked={f.permission} onChange={(e) => set('permission', e.target.checked)} />{s.permission}</label>{need('permission')}</div>
          {err && <p className="bad" role="alert">{err}</p>}
          <button className="btn btn-ink min-h-14 text-xl" disabled={state === 'sending'}>{state === 'sending' ? s.sending : s.send}</button>
        </form>
      )}
    </>
  );
}

function Pick({ label, name, multiple, onFiles }: { label: string; name: string; multiple?: boolean; onFiles: (f: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" data-f={name} className="btn btn-line" onClick={() => ref.current?.click()}>{label}</button>
      <input ref={ref} type="file" accept="image/*" multiple={multiple} hidden data-testid={name} onChange={(e) => { const x = [...(e.target.files ?? [])]; e.target.value = ''; if (x.length) onFiles(x); }} />
    </>
  );
}
function Pic({ shot, className, loading }: { shot: Shot; className: string; loading: string }) {
  if (shot.path) return <img src={`/img/${shot.path}`} alt="" className={`${className} border border-line object-cover`} />; // eslint-disable-line @next/next/no-img-element
  return <span role="status" className={`${className} hint grid place-items-center border-2 border-dashed border-mute bg-wash p-1 text-center text-sm`}>{shot.error ? '!' : loading}</span>;
}
