import type { Card } from './types';
import { ISLANDS } from './islands';

/** Every atoll from north to south, drawn on a grid of keys. "5efgh" is row 5, columns e to h.
 *  Shapes come from Natural Earth's public domain islands and reefs, one key per 0.07 degrees (about 8 km). */
const RAW: [string, string, string][] = [
  ['HA', 'Haa Alif', '0def 1defg 2efgij 3fhij 4fghij'],
  ['HDh', 'Haa Dhaalu', '5fghi 6efhi 7eh 8efg 10abc 11ab 12ab 13a'],
  ['Sh', 'Shaviyani', '9e 10efh 11efgij 12hij 13gjk 14gjk 15k'],
  ['N', 'Noonu', '16m 17lm 18m 19l 20jklm 21kl'],
  ['R', 'Raa', '15g 16fh 17fi 18fgi 19eg 20dg 21dg 22dg 23deg 24defg'],
  ['B', 'Baa', '25efgh 26efghi 27dehi 28dghi 29defgh 30efg 32efg 33e'],
  ['Lh', 'Lhaviyani', '22mn 23lmno 24lop 25klmp 26nop 27no'],
  ['K', 'Malé and Kaafu', '31m 33m 34lmn 35mno 36lmop 37lp 38lpq 39lpq 40lop 41lo 42lmno 43lmn 44n 45ln 46lmn 47lm 49lm'],
  ['AA', 'Alif Alif', '38f 39f 40cdfg 41cdfg 42cd 43cf 44cf 45c 46c'],
  ['ADh', 'Alif Dhaal', '45f 46f 47cf 48bcdf 49bcfg 50cf 51cdf 52de'],
  ['V', 'Vaavu', '49n 50kln 51kn 52klnopqr 53lmpqr 54mnop 56l 57l'],
  ['M', 'Meemu', '56mn 57nop 58lp 59lop 60lo 61lmno 62lm'],
  ['F', 'Faafu', '54efg 55degh 56degh 57egh 58f 59f'],
  ['Dh', 'Dhaalu', '58g 59egh 60efgh 61eh 62egh 63efg 64ef'],
  ['Th', 'Thaa', '65ghij 66fgjkl 67fl 68fgl 69fgjkl 70fghij 71ghi'],
  ['L', 'Laamu', '71o 72mnop 73klmo 74jko 75jkmno 76klmn'],
  ['GA', 'Gaafu Alif', '89ijkl 90il 91jl 92lm 93lmn 94n 95n 96no 97n'],
  ['GDh', 'Gaafu Dhaalu', '92hi 93gh 94f 95f 96f 97fgjkm 98ghjkl 99hi'],
  ['Gn', 'Fuvahmulah', '106m'],
  ['S', 'Addu', '110hijk 111hij 112i'],
];
export type Atoll = { code: string; name: string; slug: string; cells: [number, number][] };
export const ROWS = 113, COLS = 18;
export const ATOLLS: Atoll[] = RAW.map(([code, name, raw]) => ({ code, name, slug: code.toLowerCase(), cells: raw.split(' ').flatMap((x) => [...x.replace(/\d+/, '')].map((c) => [parseInt(x, 10), c.charCodeAt(0) - 97] as [number, number])) }));

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
/** "HDh. Kulhudhuffushi", "hdh kulhudhuffushi" and "Kulhudhuffushi" all give HDh. Anything unclear gives nothing. */
export function atollOf(island: string | null): Atoll | undefined {
  if (!island) return;
  const s = plain(island), prefix = /^([a-z]{1,3})(?:\.\s*|\s+)\S/.exec(s)?.[1];
  const hit = ATOLLS.find((a) => a.slug === prefix);
  if (hit) return hit;
  const known = ISLANDS.filter((i) => plain(i).split('. ')[1] === s);
  return known.length === 1 ? ATOLLS.find((a) => known[0].startsWith(a.code + '. ')) : ATOLLS.find((a) => plain(a.name) === s);
}
export const byAtoll = (apps: Card[]) => apps.reduce<Record<string, Card[]>>((o, a) => { const x = atollOf(a.island); if (x) (o[x.code] ??= []).push(a); return o; }, {});

/** The atoll with the most apps wears the crown. On a tie it stays with whoever got there first. */
export function crowned(by: Record<string, Card[]>): string | undefined {
  const at = (l: Card[]) => l.reduce((m, a) => (a.live_since > m ? a.live_since : m), '');
  return Object.entries(by).sort(([a, x], [b, y]) => y.length - x.length || at(x).localeCompare(at(y)) || a.localeCompare(b))[0]?.[0];
}
/** A crown made of small keys, 7 wide and 4 high. */
export const CROWN = ['x  x  x', 'x xxx x', 'xxxxxxx', 'xxxxxxx'].flatMap((r, y) => [...r].flatMap((c, x) => (c === 'x' ? [`M${x} ${y}h1.02v1.02h-1.02z`] : []))).join('');
export const GOLD = '#ffd23f';

/** Unlit, then warmer with every app. */
export const HEAT = ['#545b62', '#a9482a', '#de5122', '#ff7a45', '#ffc2a3'];
export const heat = (n: number) => HEAT[n === 0 ? 0 : n === 1 ? 1 : n < 4 ? 2 : n < 8 ? 3 : 4];

/** Lying down, north is on the left. Standing up, north is at the top. */
export function atollPath(a: Atoll, flat: boolean, dy = 0) {
  return a.cells.map(([r, c]) => `M${flat ? r + 0.14 : c + 0.14} ${((flat ? COLS - 1 - c : r) + 0.1 + dy).toFixed(2)}h.72v.6h-.72z`).join('');
}
export function atollBox(a: Atoll, flat: boolean) {
  const xs = a.cells.map(([r, c]) => (flat ? r : c)), ys = a.cells.map(([r, c]) => (flat ? COLS - 1 - c : r));
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs) + 1, h: Math.max(...ys) - Math.min(...ys) + 1 };
}
