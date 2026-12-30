'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSite } from './providers';

/** The first letters of the board, as they sit on a phonetic Thaana keyboard. Type on a real keyboard and these go down too. */
const ROWS: [string, string, string?][] = [['escape', 'o'], ['r', '', 'ރ'], ['s', '', 'ސ'], ['t', '', 'ތ'], ['n', '', 'ނ'], ['tab', 'g x3'], ['b', '', 'ބ'], ['d', '', 'ދ'], ['m', 'x3', 'މ'], ['shift', 'g x4'], ['k', '', 'ކ'], ['l', '', 'ލ'], ['h', '', 'ހ'], ['control', 'g'], ['space', 'o x6'], ['any', '']];
const NAMES: Record<string, string> = { escape: 'esc', control: 'ctrl', any: 'any key' };

export function Keyboard() {
  const { t, toast } = useSite();
  const [down, setDown] = useState('');
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog')) return;
      const k = e.key === ' ' ? 'space' : e.key.toLowerCase();
      setDown(ROWS.some(([x]) => x === k) ? k : 'any');
    };
    const off = () => setDown('');
    addEventListener('keydown', on); addEventListener('keyup', off); addEventListener('blur', off);
    return () => { removeEventListener('keydown', on); removeEventListener('keyup', off); removeEventListener('blur', off); };
  }, []);
  return (
    <div className="board" dir="ltr">
      {ROWS.map(([k, cls, thaana]) => {
        const c = `key ${cls} ${down === k ? 'dn' : ''}`;
        if (k === 'space') return <Link key={k} href="/submit" className={c}>{t.nav.launch}</Link>;
        // Only for fun, so screen readers and the Tab key skip them.
        return <button key={k} type="button" tabIndex={-1} aria-hidden="true" className={c} onClick={() => t.home.keys[k] && toast(t.home.keys[k])}>{thaana ? <span className="leg">{k.toUpperCase()}<i>{thaana}</i></span> : NAMES[k] ?? k}</button>;
      })}
    </div>
  );
}
