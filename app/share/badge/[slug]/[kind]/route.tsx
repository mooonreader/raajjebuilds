import { badgeSvg, MID } from '@/components/badge';
import { draw, latin, MARK, svgUri } from '@/lib/share-image';
import { en } from '@/lib/i18n/en';
import { getBadge } from '@/lib/supabase-public';
import type { BadgeKind } from '@/lib/types';

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; kind: string }> }) {
  const { slug, kind } = await params, k = kind as BadgeKind;
  if (!(k in en.badges.names)) return new Response(null, { status: 404 });
  const b = await getBadge(slug, k);
  if (!b?.held) return new Response('This badge isn’t held right now.', { status: 404 });
  const s = badgeSvg(k), title = k === 'island' ? latin(b.label ?? '', 'Island badge') : en.badges.names[k];
  const sub = k === 'island' ? 'Built here' : b.label ?? '';
  return draw(
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between', width: '100%', height: '100%', background: '#dfe2e5', color: '#1d2024', padding: 76 }}>
      <div style={{ display: 'flex', position: 'relative', width: 520, height: 520, alignItems: 'center', justifyContent: 'center' }}>
        <img src={svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="520" height="520" viewBox="0 0 160 160">${s.art}</svg>`)} width={520} height={520} style={{ position: 'absolute', top: 0, left: 0 }} alt="" />
        {s.mark && <div style={{ display: 'flex', position: 'absolute', left: 0, width: 520, justifyContent: 'center', top: (MID - 5) * 3.25 - s.mono * 2.05, fontFamily: 'D', fontSize: s.mono * 3.25, lineHeight: 1.26, color: s.ink, letterSpacing: -3 }}>{s.mark}</div>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
        <div style={{ fontFamily: 'D', fontSize: 84, lineHeight: 1, letterSpacing: -3 }}>{latin(b.name, title)}</div>
        <div style={{ fontFamily: 'D', fontSize: 50, marginTop: 14, color: '#565c63', letterSpacing: -1 }}>{title}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 40, fontFamily: 'T', fontSize: 34 }}>
          <span>{sub}</span><span style={{ display: 'flex', alignItems: 'center', fontFamily: 'D' }}><img src={MARK} width={60} height={60} style={{ marginRight: 16 }} alt="" />RaajjeBuilds</span>
        </div>
      </div>
    </div>, 1080, 1080, true);
}
