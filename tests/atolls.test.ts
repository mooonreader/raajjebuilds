import { describe, expect, it } from 'vitest';
import { ATOLLS, atollOf } from '@/lib/atolls';
import { ISLANDS } from '@/lib/islands';

describe('atolls', () => {
  it('finds the atoll for every suggested island, and copes with how people type', () => {
    for (const i of ISLANDS) expect(atollOf(i)?.code, i).toBe(i.split('.')[0]);
    for (const [s, c] of [['hdh kulhudhuffushi', 'HDh'], ['Male', 'K'], ['MALÉ', 'K'], ['HA.Dhidhdhoo', 'HA'], ['Fuvahmulah', 'Gn'], ['Addu', 'S'], ['ga villingili', 'GA']]) expect(atollOf(s)?.code, s).toBe(c);
    for (const s of [null, '', 'Mars', 'New York', 'x', 'Gan island']) expect(atollOf(s), String(s)).toBeUndefined();
  });
  it('has 20 atolls and never puts two on one key', () => {
    const all = ATOLLS.flatMap((a) => a.cells.map(String)); expect(ATOLLS).toHaveLength(20); expect(new Set(all).size).toBe(all.length);
  });
});
