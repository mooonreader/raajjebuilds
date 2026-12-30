import { badgeSvg, MID } from '@/components/badge';
import { en } from '@/lib/i18n/en';
import { MARK_INNER } from '@/lib/mark';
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
  const key = b.held
    ? `<svg x="7" y="7" width="50" height="50" viewBox="0 0 160 160">${s.art}<text x="80" y="${MID - 5 + s.mono * 0.36}" text-anchor="middle" fill="${s.ink}" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="${s.mono * 0.92}">${s.mark}</text></svg>`
    : `<svg x="8" y="8" width="48" height="48" viewBox="0 0 64 64">${MARK_INNER}</svg>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="64" viewBox="0 0 220 64" role="img" aria-label="${esc(title)} RaajjeBuilds"><rect x="1" y="1" width="218" height="62" rx="10" fill="#fff" stroke="#1d2024" stroke-width="2"/>${key}<g fill="#1d2024" font-family="Arial,Helvetica,sans-serif"><text x="67" y="27" font-size="12">${esc(title.slice(0, 24))}</text><text x="67" y="46" font-size="18" font-weight="700">RaajjeBuilds</text></g></svg>`;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=3600, s-maxage=600', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}
