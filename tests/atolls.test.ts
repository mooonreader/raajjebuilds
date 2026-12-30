import { describe, expect, it } from 'vitest';
import type { Card } from '@/lib/types';
import { ATOLLS, atollOf, crowned } from '@/lib/atolls';
import { ISLANDS } from '@/lib/islands';

describe('atolls', () => {
  it('finds the atoll for every suggested island, and copes with how people type', () => {
    for (const i of ISLANDS) expect(atollOf(i)?.code, i).toBe(i.split('.')[0]);
    for (const [s, c] of [['hdh kulhudhuffushi', 'HDh'], ['Male', 'K'], ['MALÉ', 'K'], ['HA.Dhidhdhoo', 'HA'], ['Fuvahmulah', 'Gn'], ['Addu', 'S'], ['ga villingili', 'GA']]) expect(atollOf(s)?.code, s).toBe(c);
    for (const s of [null, '', 'Mars', 'New York', 'x', 'Gan island']) expect(atollOf(s), String(s)).toBeUndefined();
  });
  it('crowns the atoll with the most apps, and on a tie the one that got there first', () => {
    const l = (...d: string[]) => d.map((live_since) => ({ live_since }) as Card);
    expect(crowned({})).toBeUndefined();
    expect(crowned({ K: l('2027-01-01'), S: l('2027-01-02', '2027-01-05') })).toBe('S');
    expect(crowned({ K: l('2027-01-01', '2027-01-09'), S: l('2027-01-02', '2027-01-05') })).toBe('S');
  });
  it('has 20 atolls and never puts two on one key', () => {
    const all = ATOLLS.flatMap((a) => a.cells.map(String)); expect(ATOLLS).toHaveLength(20); expect(new Set(all).size).toBe(all.length);
  });
});
