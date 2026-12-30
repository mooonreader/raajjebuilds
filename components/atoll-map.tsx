import Link from 'next/link';
import { ATOLLS, atollBox, atollPath, COLS, HEAT, heat, ROWS, type Atoll } from '@/lib/atolls';

const count = (n: number) => (n === 1 ? '1 app' : `${n} apps`);
/** The country as a backlit keyboard. Wide screens get it lying down, phones get it standing up. */
export function AtollMap({ counts, only }: { counts: Record<string, number>; only?: string }) {
  const draw = (flat: boolean) => (
    <svg viewBox={flat ? `-1 -3.5 ${ROWS + 2} ${COLS + 6.5}` : `-9 -1 ${COLS + 18} ${ROWS + 2}`} className={flat ? 'atolls hidden w-full md:block' : 'atolls mx-auto block w-full max-w-sm md:hidden'} role="group" aria-label="Map of the Maldives">
      {ATOLLS.map((a, i) => {
        const b = atollBox(a, flat), n = counts[a.code] ?? 0, east = side(a);
        const at = flat ? { x: b.x + b.w / 2, y: east ? b.y - 0.9 : b.y + b.h + 2, textAnchor: 'middle' as const } : { x: east ? b.x + b.w + 1 : b.x - 1, y: b.y + b.h / 2 + 0.6, textAnchor: east ? 'start' as const : 'end' as const };
        return (
          <Link key={a.code} href={`/atolls/${a.slug}`} aria-label={`${a.name}, ${count(n)}`} className="atoll" style={{ '--i': i, opacity: only && only !== a.code ? 0.45 : undefined } as React.CSSProperties}>
            <rect x={b.x - 0.6} y={b.y - 0.6} width={b.w + 1.2} height={b.h + 1.2} fill="transparent" />
            <path d={atollPath(a, flat, 0.22)} fill="#121416" stroke="#121416" strokeWidth=".14" strokeLinejoin="round" />
            <path className="caps" d={atollPath(a, flat)} fill={heat(n)} stroke={heat(n)} strokeWidth=".14" strokeLinejoin="round" />
            <text {...at} fill={n ? '#fff' : '#c3c9ce'} fontSize={flat ? 1.7 : 2.1} fontWeight={n ? 800 : 600}>{a.code}{n > 0 && ` ${n}`}</text>
          </Link>
        );
      })}
    </svg>
  );
  return <>{draw(true)}{draw(false)}</>;
}
/** True when the label belongs on the eastern, open-sea side of the atoll. */
const EAST = new Set(['HA', 'Sh', 'N', 'Lh', 'K', 'V', 'M', 'L', 'GA', 'Gn', 'S']);
const side = (a: Atoll) => EAST.has(a.code);

export const Heat = () => (
  <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[.9375rem]">
    {['No apps yet', '1', '2 to 3', '4 to 7', '8 or more'].map((l, i) => <span key={l} className="flex items-center gap-1.5"><span className="size-3.5 rounded-[3px]" style={{ background: HEAT[i] }} />{l}</span>)}
  </p>
);
