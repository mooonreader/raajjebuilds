import { en, type Dict } from './en';
import { dv } from './dv';

export type Lang = 'en' | 'dv';
// Dhivehi stays off until every line in dv.ts is approved. Then set DHIVEHI_APPROVED=yes in the hosting settings.
export const LANGS: Lang[] = process.env.DHIVEHI_APPROVED === 'yes' ? ['en', 'dv'] : ['en'];
export const dir = (l: Lang) => (l === 'dv' ? 'rtl' : 'ltr');

function merge<T>(base: T, over: unknown): T {
  if (over === undefined) return base;
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return over as T;
  const o = over as Record<string, unknown>;
  return Object.fromEntries(Object.entries(base).map(([k, v]) => [k, merge(v, o[k])])) as T;
}
export const dict = (l: Lang): Dict => (l === 'dv' ? merge(en, dv) : en);
export const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ''));
export const date = (iso: string, l: Lang = 'en') =>
  new Intl.DateTimeFormat(l === 'dv' ? 'dv-MV' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Indian/Maldives' }).format(new Date(iso.length === 10 ? iso + 'T00:00:00+05:00' : iso));
