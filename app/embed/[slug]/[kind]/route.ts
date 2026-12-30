import { badgeSvg } from '@/components/badge';
import { en } from '@/lib/i18n/en';
import { getBadge } from '@/lib/supabase-public';
import type { BadgeKind } from '@/lib/types';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** The small badge builders put on their own site. If it is no longer held, it turns into a plain "Find us" badge. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string; kind: string }> }) {
  const { slug, kind } = await params, k = kind as BadgeKind;
  if (!(k in en.badges.names)) return new Response(null, { status: 404 });
  const b = await getBadge(slug, k);
  if (!b) return new Response(null, { status: 404 });
  const s = badgeSvg(k), title = b.held ? (k === 'island' ? b.label ?? '' : en.badges.names[k]) : 'Find us on';
  const lid = b.held
    ? `<svg x="7" y="7" width="50" height="50" viewBox="0 0 160 160">${s.rings}<text x="78" y="${80 + s.mono * 0.36}" text-anchor="middle" fill="${s.ink}" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="${s.mono * 0.92}">${s.mark}</text></svg>`
    : `<svg x="10" y="7" width="44" height="50" viewBox="0 0 48 56"><path fill="#17120e" d="M2 2h12v52H2zM18 38h11l17 16H30z"/><path fill="#d8232f" d="M18 2h10a16 16 0 0 1 0 32H18z"/><path fill="#ffc310" d="M18 9h10a9 9 0 0 1 0 18H18z"/><path fill="#0a8a69" d="M18 15h10a3 3 0 0 1 0 6H18z"/></svg>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="64" viewBox="0 0 220 64" role="img" aria-label="${esc(title)} RaajjeBuilds"><rect x="1" y="1" width="218" height="62" rx="4" fill="#fff" stroke="#17120e" stroke-width="2"/>${lid}<g fill="#17120e" font-family="Arial,Helvetica,sans-serif"><text x="67" y="27" font-size="12">${esc(title.slice(0, 24))}</text><text x="67" y="46" font-size="18" font-weight="700">RaajjeBuilds</text></g></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600, s-maxage=600', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}
