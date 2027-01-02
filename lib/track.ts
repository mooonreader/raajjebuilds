'use client';
// Counts visits without cookies or an ID for the person. See the privacy page and the visits table for what is kept.
type Kind = 'view' | 'time' | 'open' | 'share' | 'vote' | 'voted' | 'ask' | 'signin';
type Event = { visit: string; kind: Kind; path: string; label?: string; secs?: number; first_today?: boolean; last_day?: string; from?: string };

const QUIET = 30 * 60_000, memory: Record<string, string> = {};
// Some browsers block storage. Counting then still works until the page closes.
const get = (k: string) => { try { return localStorage.getItem(k) ?? memory[k] ?? null; } catch { return memory[k] ?? null; } };
const set = (k: string, v: string) => { memory[k] = v; try { localStorage.setItem(k, v); } catch { /* memory has it */ } };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Indian/Maldives' }).format(new Date());
const clean = (p: string) => p.replace(/^\/(en|dv)(?=\/|$)/, '').replace(/\/+$/, '') || '/';

let queue: Event[] = [], timer: ReturnType<typeof setTimeout> | undefined;
const off = () => {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.webdriver || n.globalPrivacyControl === true || n.doNotTrack === '1' || get('rb-skip') === '1';
};
/** Admins are not visitors. The choice stays on this device, so it also holds when they are signed out. */
export function skipMe() { set('rb-skip', '1'); queue = []; }

export function flush() {
  clearTimeout(timer); timer = undefined;
  if (!queue.length) return;
  const body = JSON.stringify(queue.splice(0, 30));
  try { if (navigator.sendBeacon('/api/visit', body)) return; } catch { /* try the other way */ }
  fetch('/api/visit', { method: 'POST', body, keepalive: true }).catch(() => {});
}

export function track(kind: Kind, extra: { label?: string; secs?: number; path?: string } = {}) {
  const path = clean(extra.path ?? location.pathname);
  if (off() || /^\/admin(\/|$)/.test(path)) return;
  let v: { id: string; at: number } | null = null;
  try { v = JSON.parse(get('rb-visit') ?? 'null'); } catch { /* start again */ }
  const fresh = !v || Date.now() - v.at > QUIET;
  const e: Event = { ...extra, kind, path, visit: fresh ? crypto.randomUUID() : v!.id };
  set('rb-visit', JSON.stringify({ id: e.visit, at: Date.now() }));
  if (kind === 'view') {
    const d = today(), last = get('rb-day');
    if (last !== d) { e.first_today = true; if (last) e.last_day = last; set('rb-day', d); }
    if (fresh) e.from = new URLSearchParams(location.search).get('utm_source') || document.referrer;
  }
  queue.push(e);
  // Sent in small groups, so a visit costs one or two requests instead of ten.
  if (queue.length >= 20) flush(); else timer ??= setTimeout(flush, 8000);
}
