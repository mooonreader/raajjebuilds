// node tests/shot.mjs <outDir> <width> path[:login] ...
import { chromium } from 'playwright-core';
import { cookiesFor } from './session.mjs';
const [out, width, ...paths] = process.argv.slice(2);
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
for (const p of paths) {
  const [path, who] = p.split('@');
  const c = await b.newContext({ viewport: { width: +width, height: +width < 700 ? 844 : 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  if (who) await c.addCookies(await cookiesFor(who + '@test.example'));
  const g = await c.newPage(); const errs = [];
  g.on('console', (m) => m.type() === 'error' && errs.push(m.text())); g.on('pageerror', (e) => errs.push(String(e)));
  await g.goto('http://localhost:3000' + path, { waitUntil: 'networkidle' });
  const wide = await g.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  await g.screenshot({ path: `${out}/${width}${path.replace(/\W+/g, '_')}.png`, fullPage: true });
  console.log(path, 'overflow', wide, errs.slice(0, 3)); await c.close();
}
await b.close();
