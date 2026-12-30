import type { BadgeKind } from '@/lib/types';

/** Badges are keys. Colour and what's printed on top say which one it is. */
export const BADGE: Record<BadgeKind, { cap: string; side: string; top: string; ink: string; mark: string; mono: number }> = {
  'month-winner': { cap: '#ff5b22', side: '#b83606', top: '#ff7341', ink: '#1b0b04', mark: '#1', mono: 62 },
  'top-10': { cap: '#3d4248', side: '#1b1d20', top: '#4b5158', ink: '#ffffff', mark: '10', mono: 62 },
  island: { cap: '#e9ebec', side: '#a9afb3', top: '#f7f7f4', ink: '#1d2024', mark: '', mono: 40 },
};
/** The middle of the key's top, on the 160 grid. */
export const MID = 71;
export function badgeSvg(kind: BadgeKind) {
  const b = BADGE[kind];
  // An island with its atoll around it.
  const isle = kind === 'island' ? `<circle cx="80" cy="${MID}" r="13" fill="#ff5b22"/>` + Array.from({ length: 9 }, (_, i) => `<circle cx="80" cy="${MID - 32}" r="${i % 3 ? 4 : 6.5}" fill="#1d2024" transform="rotate(${i * 40} 80 ${MID})"/>`).join('') : '';
  return { ...b, art: `<rect x="8" y="18" width="144" height="136" rx="30" fill="${b.side}"/><rect x="8" y="6" width="144" height="130" rx="30" fill="${b.cap}"/><rect x="20" y="13" width="120" height="106" rx="23" fill="${b.top}"/>` + isle };
}
export function BadgeKey({ kind, className = 'size-20' }: { kind: BadgeKind; className?: string }) {
  const b = badgeSvg(kind);
  return (
    <svg viewBox="0 0 160 160" className={`badge-key ${className}`} aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: b.art }} />
      <text x="80" y={MID - 5 + b.mono * 0.36} textAnchor="middle" fill={b.ink} style={{ font: `800 ${b.mono}px var(--font-display)`, letterSpacing: '-.02em' }}>{b.mark}</text>
    </svg>
  );
}
