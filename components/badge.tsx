import type { BadgeKind } from '@/lib/types';

/** Badges are lacquer lids seen from above. Colour order and centre say which one it is. */
export const BADGE: Record<BadgeKind, { rings: string[]; ink: string; mark: string; mono: number }> = {
  'weekly-1': { rings: ['#17120e', '#ffc310', '#17120e', '#bf1420'], ink: '#ffffff', mark: '1', mono: 62 },
  'weekly-2': { rings: ['#17120e', '#bf1420', '#17120e', '#ffc310'], ink: '#17120e', mark: '2', mono: 62 },
  'weekly-3': { rings: ['#17120e', '#ffc310', '#17120e', '#00614a'], ink: '#ffffff', mark: '3', mono: 62 },
  'top-10': { rings: ['#00614a', '#ffffff', '#00614a', '#17120e'], ink: '#ffc310', mark: '10', mono: 50 },
  'first-50': { rings: ['#bf1420', '#ffc310', '#00614a', '#ffffff'], ink: '#17120e', mark: '50', mono: 48 },
  island: { rings: ['#00614a', '#ffc310', '#ffffff', '#00614a'], ink: '#ffffff', mark: '', mono: 40 },
};
const R = [80, 71, 62, 54];
export function badgeSvg(kind: BadgeKind) {
  const b = BADGE[kind];
  const notches = kind.startsWith('weekly') ? Array.from({ length: 24 }, (_, i) => `<rect x="78.5" y="2.5" width="3" height="5" fill="#fff" transform="rotate(${i * 15} 80 80)"/>`).join('') : '';
  // An island with its atoll around it, drawn as plain rings.
  const isle = kind === 'island' ? '<circle cx="80" cy="80" r="17" fill="#ffc310"/>' + Array.from({ length: 9 }, (_, i) => `<circle cx="80" cy="42" r="${i % 3 ? 4 : 6}" fill="#fff" transform="rotate(${i * 40} 80 80)"/>`).join('') : '';
  return { ...b, rings: b.rings.map((c, i) => `<circle cx="80" cy="80" r="${R[i]}" fill="${c}"/>`).join('') + notches + isle };
}
export function BadgeLid({ kind, className = 'size-20' }: { kind: BadgeKind; className?: string }) {
  const b = badgeSvg(kind);
  return (
    <svg viewBox="0 0 160 160" className={className} aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: b.rings }} />
      <text x="78" y={80 + b.mono * 0.36} textAnchor="middle" fill={b.ink} style={{ font: `800 ${b.mono}px var(--font-display)`, letterSpacing: '-.04em' }}>{b.mark}</text>
    </svg>
  );
}
