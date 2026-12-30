'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { burst, calm, float, swim } from '@/lib/fun';
import { useSite } from './providers';

/** The first letters of the board, as they sit on a phonetic Thaana keyboard. Type on a real keyboard and these go down too. */
const ROWS: [string, string, string?][] = [['escape', 'o'], ['r', '', 'ރ'], ['s', '', 'ސ'], ['t', '', 'ޓ'], ['n', '', 'ނ'], ['tab', 'g x3'], ['b', '', 'ބ'], ['d', '', 'ޑ'], ['m', 'x3', 'މ'], ['shift', 'g x4'], ['k', '', 'ކ'], ['a', '', 'އ'], ['p', '', 'ޕ'], ['control', 'g'], ['space', 'o x6'], ['any', '']];
const NAMES: Record<string, string> = { escape: 'esc', control: 'ctrl', any: 'any key' };
/** What the grey and orange keys do to themselves, or to the whole board. */
const MOVES: Record<string, { whole?: true; ms: number; to: string[] }> = {
  escape: { ms: 900, to: ['none', 'translate(-14px,-70px) rotate(-28deg)', 'translate(10px,-34px) rotate(200deg)', 'translateY(0) rotate(360deg)', 'translateY(-10px) rotate(360deg)', 'rotate(360deg)'] },
  tab: { ms: 500, to: ['none', 'translateX(16px)', 'translateX(-5px)', 'none'] },
  shift: { whole: true, ms: 550, to: ['none', 'translateX(26px) rotate(1.2deg)', 'translateX(-10px) rotate(-.5deg)', 'none'] },
  control: { whole: true, ms: 600, to: ['none', 'rotate(-1.6deg)', 'rotate(1.6deg)', 'rotate(-1deg)', 'rotate(.6deg)', 'none'] },
};

export function Keyboard() {
  const { t, toast } = useSite();
  const [down, setDown] = useState(''), [lit, setLit] = useState(false);
  const board = useRef<HTMLDivElement>(null), typed = useRef(''), hit = useRef<(k: string) => void>(() => {});
  useEffect(() => {
    hit.current = (k) => {
      const b = board.current!, i = ROWS.findIndex(([x]) => x === k), key = b.children[i] as HTMLElement | undefined;
      if (!key) return;
      const still = calm(), m = MOVES[k], thaana = ROWS[i][2];
      if (!still) {
        // A press sends a small wave through the other keys.
        const at = (e: Element) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, [x, y] = at(key), big = k === 'any' ? 13 : 3.5;
        if (!m?.whole) for (const e of b.children) if (e !== key) { const [p, q] = at(e), far = Math.hypot(p - x, q - y); e.animate([{ transform: 'none' }, { transform: `translateY(${-big}px)` }, { transform: `translateY(${big / 3}px)` }, { transform: 'none' }], { duration: 330, delay: far * 0.55, easing: 'ease-out' }); }
        if (m) (m.whole ? b : key).animate(m.to.map((transform) => ({ transform })), { duration: m.ms, easing: 'ease-in-out' });
        if (k === 'any') burst(key, 20);
        if (thaana) float(key, thaana);
      }
      if (t.home.keys[k]) toast(t.home.keys[k]);
      typed.current = (typed.current + (k.length === 1 ? k : ' ')).slice(-4);
      if (typed.current === 'dark') { setLit((v) => !v); toast(t.home.keys.dark); }
      if (typed.current.endsWith('mas')) { swim(); toast(t.home.keys.mas); }
    };
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.altKey || (e.ctrlKey && e.key !== 'Control') || (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, dialog'))) return;
      const k = e.key === ' ' ? 'space' : e.key.toLowerCase(), known = ROWS.some(([x]) => x === k) ? k : 'any';
      setDown(known);
      // Tab, Shift, Ctrl, Space, arrows and the rest have real jobs, so they only go down. Letters and Esc play.
      if (known.length === 1 || known === 'escape') hit.current(known);
    };
    const off = () => setDown('');
    addEventListener('keydown', on); addEventListener('keyup', off); addEventListener('blur', off);
    return () => { removeEventListener('keydown', on); removeEventListener('keyup', off); removeEventListener('blur', off); };
  }, []);
  return (
    <div ref={board} className={`board ${lit ? 'lit' : ''}`} dir="ltr">
      {ROWS.map(([k, cls, thaana], i) => {
        const c = `key ${cls} ${down === k ? 'dn' : ''}`, style = { '--i': i } as React.CSSProperties;
        if (k === 'space') return <Link key={k} href="/submit" className={c} style={style}>{t.nav.launch}</Link>;
        // Only for fun, so screen readers and the Tab key skip them.
        return <button key={k} type="button" tabIndex={-1} aria-hidden="true" className={c} style={style} onClick={() => hit.current(k)}>{thaana ? <span className="leg">{k.toUpperCase()}<i>{thaana}</i></span> : NAMES[k] ?? k}</button>;
      })}
    </div>
  );
}
