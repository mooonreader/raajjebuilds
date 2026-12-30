/** Small, quick, never in the way. Everything here does nothing when someone asks their device for less motion. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Turns rows of x into one path of little keys. */
export const pixels = (rows: string[]) => rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === 'x' ? [`M${x} ${y}h1.02v1.02h-1.02z`] : []))).join('');
export const BOAT = pixels(['     x     ', '    xx     ', '   xxx    x', '  xxxx   xx', '     x   x ', 'xxxxxxxxxx ', ' xxxxxxxx  ']);
const FISH = pixels(['  xxxx   x', ' xxxxxx xx', 'xx xxxxxx ', ' xxxxxx xx', '  xxxx   x']);

const layer = (el: Element, x: number, y: number) => {
  Object.assign((el as HTMLElement).style, { position: 'fixed', left: `${x}px`, top: `${y}px`, zIndex: '60', pointerEvents: 'none' });
  el.setAttribute('aria-hidden', 'true'); document.body.append(el); return el;
};
const COLOURS = ['#ff5b22', '#ffffff', '#3d4248', '#ffd23f', '#96a2ad'];

/** Keycaps fly out of something. */
export function burst(from: Element, n = 14) {
  if (calm()) return;
  const b = from.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const s = 9 + Math.random() * 9, e = document.createElement('i'), a = (i / n) * 2 * Math.PI + Math.random() * 0.5, d = 46 + Math.random() * 58, x = Math.cos(a) * d, y = Math.sin(a) * d - 34;
    Object.assign(e.style, { width: `${s}px`, height: `${s}px`, borderRadius: '3px', background: COLOURS[i % COLOURS.length], boxShadow: '0 2px 0 rgb(0 0 0 / .35)' });
    layer(e, b.x + b.width / 2 - s / 2, b.y + b.height / 2 - s / 2).animate([
      { transform: 'none', opacity: 1 }, { transform: `translate(${x}px,${y}px) rotate(${x * 2}deg)`, opacity: 1, offset: 0.55, easing: 'ease-in' }, { transform: `translate(${x * 1.25}px,${y + 110}px) rotate(${x * 4}deg)`, opacity: 0 },
    ], { duration: 750 + Math.random() * 350, easing: 'cubic-bezier(.15,.8,.35,1)' }).onfinish = () => e.remove();
  }
}
/** One letter floats up from its key. */
export function float(from: Element, text: string) {
  if (calm()) return;
  const b = from.getBoundingClientRect(), e = document.createElement('i'), tilt = Math.random() * 40 - 20;
  e.textContent = text; Object.assign(e.style, { font: '800 2rem/1 var(--font-display)', color: '#ff5b22' });
  layer(e, b.x + b.width / 2 - 10, b.y - 14).animate([{ transform: 'translateY(16px) scale(.4)', opacity: 0 }, { transform: 'translateY(-18px)', opacity: 1, offset: 0.25 }, { transform: `translateY(-96px) rotate(${tilt}deg)`, opacity: 0 }], { duration: 950, easing: 'ease-out' }).onfinish = () => e.remove();
}
/** A school of fish crosses the screen. */
export function swim() {
  if (calm()) return;
  for (let i = 0; i < 11; i++) {
    const w = 26 + Math.random() * 44, s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), y = innerHeight * (0.18 + Math.random() * 0.62), go = -(innerWidth + 160);
    s.setAttribute('viewBox', '0 0 10 5'); s.setAttribute('width', String(w)); s.innerHTML = `<path d="${FISH}" fill="${['#ff5b22', '#3d4248', '#ff7a45', '#96a2ad'][i % 4]}"/>`;
    layer(s, innerWidth + 20, y).animate([0, 0.25, 0.5, 0.75, 1].map((p, k) => ({ transform: `translate(${go * p}px,${k % 2 ? 18 : -18}px)`, easing: 'ease-in-out' })), { duration: 2600 + Math.random() * 1500, delay: i * 130, fill: 'backwards' }).onfinish = () => s.remove();
  }
}
