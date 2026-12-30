import 'server-only';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import type { ReactElement } from 'react';
import { serviceClient } from './supabase-server';

const font = (f: string) => readFile(join(process.cwd(), 'assets', f));
/** JPEG keeps previews small enough for WhatsApp and Viber. */
export async function draw(el: ReactElement, width: number, height: number, png = false, maxAge = 300) {
  const [d, t] = await Promise.all([font('display.ttf'), font('text.ttf')]);
  const img = new ImageResponse(el, { width, height, fonts: [{ name: 'D', data: d, weight: 800 }, { name: 'T', data: t, weight: 500 }] });
  const s = sharp(Buffer.from(await img.arrayBuffer()));
  const out = png ? await s.png({ palette: true }).toBuffer() : await s.jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(out), { headers: { 'Content-Type': png ? 'image/png' : 'image/jpeg', 'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}, stale-while-revalidate=86400` } });
}
export async function logoData(path: string, size: number) {
  const { data } = await serviceClient().storage.from('images').download(path);
  if (!data) return null;
  return `data:image/png;base64,${(await sharp(Buffer.from(await data.arrayBuffer())).resize(size, size).png().toBuffer()).toString('base64')}`;
}
export const svgUri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
export const MARK = (stem: string) => svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="280" viewBox="0 0 48 56"><path fill="${stem}" d="M2 2h12v52H2zM18 38h11l17 16H30z"/><path fill="#d8232f" d="M18 2h10a16 16 0 0 1 0 32H18z"/><path fill="#17120e" d="M18 7h10a11 11 0 0 1 0 22H18z"/><path fill="#ffc310" d="M18 9h10a9 9 0 0 1 0 18H18z"/><path fill="#17120e" d="M18 13h10a5 5 0 0 1 0 10H18z"/><path fill="#0a8a69" d="M18 15h10a3 3 0 0 1 0 6H18z"/></svg>`);
export const Bands = ({ k = 1 }: { k?: number }) => (
  <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
    {[['#bf1420', 28], ['#17120e', 5], ['#ffc310', 16], ['#17120e', 5], ['#00614a', 9]].map(([c, h], i) => <div key={i} style={{ background: c as string, height: (h as number) * k }} />)}
  </div>
);
/** The share font covers Latin letters. Other scripts fall back to the app's logo and our name. */
export const latin = (s: string, or = '') => (/^[\u0020-\u00ff\u2013\u2014\u2018-\u201d\u2022\u2026]+$/.test(s) ? s : or);
