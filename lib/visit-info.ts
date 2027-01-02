import { isAndroid, isInApp } from './inapp';

export const isBot = (ua: string) => !ua || /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|whatsapp\/|curl|python|monitor/i.test(ua);
export const deviceOf = (ua: string) => /iPad|Tablet/i.test(ua) || (isAndroid(ua) && !/Mobile/i.test(ua)) ? 'Tablet' : /iPhone|iPod/i.test(ua) ? 'iPhone' : isAndroid(ua) ? 'Android phone' : /Mobi/i.test(ua) ? 'Other phone' : 'Computer';

const KNOWN: [RegExp, string][] = [
  [/tiktok|musical_ly|bytedance|trill_/i, 'TikTok'], [/instagram/i, 'Instagram'], [/facebook|^fb$|fb\.(com|me)|FBAN|FBAV|FB_IAB|messenger/i, 'Facebook'], [/viber/i, 'Viber'],
  [/whatsapp|wa\.me/i, 'WhatsApp'], [/telegram|t\.me$/i, 'Telegram'], [/linkedin|lnkd/i, 'LinkedIn'], [/twitter|^t\.co$|^x\.com$|^x$/i, 'X'], [/snapchat/i, 'Snapchat'],
  [/youtu\.?be/i, 'YouTube'], [/reddit/i, 'Reddit'], [/threads/i, 'Threads'], [/(^|\.)google\./i, 'Google search'], [/(^|\.)bing\.com/i, 'Bing search'], [/duckduckgo/i, 'DuckDuckGo'],
];
const known = (s: string) => KNOWN.find(([r]) => r.test(s))?.[1];
/** Where a visit came from: a tagged link or the site before this one, else the app whose built-in browser opened us. Only the site name is kept. */
export function sourceOf(from: string, ua: string, host: string) {
  let s = from.trim();
  try { s = new URL(s).hostname.replace(/^www\./, ''); } catch { /* a tag such as tiktok, or empty */ }
  if (s && s !== host.replace(/^www\./, '') && !/^accounts\.google\.|^github\.com$|supabase\.co$/i.test(s)) {
    const name = known(s) ?? s.toLowerCase().replace(/[^a-z0-9._ -]/g, '').slice(0, 60);
    if (name) return name;
  }
  return isInApp(ua) ? known(ua) ?? 'Another app' : null;
}
