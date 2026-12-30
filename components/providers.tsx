'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { call, hasSession, supabase } from '@/lib/supabase-browser';
import { fill, type Lang } from '@/lib/i18n';
import type { Dict } from '@/lib/i18n/en';
import type { Me } from '@/lib/types';
import { androidIntent, isAndroid, isInApp } from '@/lib/inapp';

type Pending = { id: string; name: string; at: number };
type VoteState = { voted: boolean; votes: number; week_votes: number };
type Ctx = {
  t: Dict; lang: Lang; me: Me | null; ready: boolean; toast: (m: string) => void; signIn: (vote?: { id: string; name: string }) => void;
  vote: (app: { id: string; name: string }, on: boolean) => Promise<boolean>; results: Record<string, VoteState>;
};
const C = createContext<Ctx>(null!);
export const useSite = () => useContext(C);
const KEY = 'rb-pending-vote';

export function Providers({ children, t, lang }: { children: ReactNode; t: Dict; lang: Lang }) {
  const [me, setMe] = useState<Me | null>(null);
  const [ready, setReady] = useState(false);
  const [msg, setMsg] = useState<{ text: string; n: number } | null>(null);
  const [results, setResults] = useState<Record<string, VoteState>>({});
  const [asking, setAsking] = useState<{ vote?: { id: string; name: string } } | null>(null);
  const router = useRouter();
  const toast = useCallback((text: string) => setMsg({ text, n: Date.now() }), []);

  useEffect(() => { if (!msg) return; const id = setTimeout(() => setMsg(null), 5000); return () => clearTimeout(id); }, [msg]);

  const send = useCallback(async (app: { id: string; name: string }, on: boolean) => {
    try {
      const r = await call<{ ok: boolean; error?: string } & VoteState>(on ? 'cast_vote' : 'remove_vote', { p_app: app.id });
      if (!r.ok) { toast(t.errors[r.error ?? ''] ?? t.errors.offline); return r.error ?? 'error'; }
      setResults((s) => ({ ...s, [app.id]: { voted: r.voted, votes: r.votes, week_votes: r.week_votes } }));
      setMe((m) => m && { ...m, voted: on ? [...new Set([...m.voted, app.id])] : m.voted.filter((x) => x !== app.id) });
      toast(on ? fill(t.vote.thanks, { app: app.name }) : t.vote.removed);
      return null;
    } catch { toast(t.errors.offline); return 'offline'; }
  }, [t, toast]);

  useEffect(() => {
    if (new URLSearchParams(location.search).has('signin')) {
      toast(t.errors.signin); router.replace(location.pathname);
    }
    if (!hasSession()) { setReady(true); return; }
    (async () => {
      try {
        const m = await call<Me | null>('me');
        setMe(m);
        const raw = localStorage.getItem(KEY);
        if (m && raw) {
          // Finishes the vote the person tapped before signing in.
          localStorage.removeItem(KEY);
          const p = JSON.parse(raw) as Pending;
          if (Date.now() - p.at < 15 * 60_000 && !m.voted.includes(p.id)) await send(p, true);
        }
      } catch { /* browsing still works without a session */ }
      setReady(true);
    })();
  }, [router, send, t, toast]);

  const signIn = useCallback((vote?: { id: string; name: string }) => setAsking({ vote }), []);
  const vote = useCallback(async (app: { id: string; name: string }, on: boolean) => {
    if (!hasSession()) { signIn(app); return false; }
    const err = await send(app, on);
    if (err === 'login') signIn(app);
    return !err;
  }, [send, signIn]);

  return (
    <C.Provider value={{ t, lang, me, ready, toast, signIn, vote, results }}>
      {children}
      {asking && <SignIn vote={asking.vote} onClose={() => setAsking(null)} />}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-5">
        {msg && <p key={msg.n} className="toast rounded bg-ink px-5 py-3 font-semibold text-white shadow-[0_0_0_3px_var(--color-gold)]">{msg.text}</p>}
      </div>
    </C.Provider>
  );
}

export function Modal({ children, onClose, label }: { children: ReactNode; onClose: () => void; label: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useSite();
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); }, []);
  return (
    <dialog ref={ref} aria-label={label} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="w-[min(28rem,calc(100vw-2rem))] rounded bg-white text-ink">
      <div className="bands-sm" />
      <div className="p-6">
        {children}
        <button type="button" className="link mt-4 min-h-11" onClick={() => ref.current?.close()}>{t.login.close}</button>
      </div>
    </dialog>
  );
}

export function CopyButton({ text, label, done, className = 'btn btn-line' }: { text: string; label: string; done: string; className?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" className={className} onClick={async () => {
      try { await navigator.clipboard.writeText(text); } catch {
        const a = document.createElement('textarea'); a.value = text; document.body.append(a); a.select(); document.execCommand('copy'); a.remove();
      }
      setOk(true); setTimeout(() => setOk(false), 2500);
    }}>{ok ? done : label}</button>
  );
}

function SignIn({ vote, onClose }: { vote?: { id: string; name: string }; onClose: () => void }) {
  const { t, toast } = useSite();
  const [busy, setBusy] = useState(false);
  const ua = navigator.userAgent, inApp = isInApp(ua);
  const go = async () => {
    setBusy(true);
    try {
      if (vote) localStorage.setItem(KEY, JSON.stringify({ ...vote, at: Date.now() } satisfies Pending));
      else localStorage.removeItem(KEY);
      const next = location.pathname;
      const { error } = await (await supabase()).auth.signInWithOAuth({
        provider: 'google', options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}`, queryParams: { prompt: 'select_account' } },
      });
      if (error) throw error;
    } catch { toast(t.errors.offline); setBusy(false); }
  };
  const title = inApp ? t.login.inAppTitle : vote ? fill(t.login.voteTitle, { app: vote.name }) : t.login.title;
  return (
    <Modal onClose={onClose} label={title}>
      <h2 className="text-2xl">{title}</h2>
      {inApp ? (
        <>
          <p className="mt-3">{t.login.inAppBody}</p>
          {isAndroid(ua) ? <a className="btn btn-gold mt-5 w-full" href={androidIntent(location.href)}>{t.login.open}</a> : <p className="mt-3">{t.login.inAppIos}</p>}
          <CopyButton text={location.href} label={t.login.copy} done={t.login.copied} className="btn btn-line mt-3 w-full" />
        </>
      ) : (
        <>
          <p className="mt-3">{t.login.body}</p>
          <button type="button" className="btn btn-ink mt-5 w-full" disabled={busy} onClick={go}><GoogleG /> {t.login.google}</button>
          <p className="hint mt-4">{t.login.agree} <a className="link" href="/terms">{t.footer.terms}</a> {t.login.and} <a className="link" href="/privacy">{t.footer.privacy}</a>.</p>
        </>
      )}
    </Modal>
  );
}
const GoogleG = () => (
  <span className="grid size-7 place-items-center rounded-full bg-white"><svg viewBox="0 0 18 18" className="size-[18px]" aria-hidden="true">
    <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" /><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" /><path fill="#FBBC05" d="M3.97 10.71a5.4 5.4 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3.01-2.33z" /><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
  </svg></span>
);
