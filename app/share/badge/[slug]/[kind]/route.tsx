import { badgeSvg } from '@/components/badge';
import { draw, latin, MARK, svgUri } from '@/lib/share-image';
import { date } from '@/lib/i18n';
import { en } from '@/lib/i18n/en';
import { getBadge } from '@/lib/supabase-public';
import type { BadgeKind } from '@/lib/types';

export async function GET(_: Request, { params }: { params: Promise<{ slug: string; kind: string }> }) {
  const { slug, kind } = await params, k = kind as BadgeKind;
  if (!(k in en.badges.names)) return new Response(null, { status: 404 });
  const b = await getBadge(slug, k);
  if (!b?.held) return new Response('This badge isn’t held right now.', { status: 404 });
  const s = badgeSvg(k), title = k === 'island' ? latin(b.label ?? '', 'Island badge') : en.badges.names[k];
  const sub = b.week ? `Week of ${date(b.week)}` : k === 'island' ? 'Built here' : b.label ?? '';
  return draw(
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'space-between', width: '100%', height: '100%', background: '#fff', color: '#17120e', padding: 76 }}>
      <div style={{ display: 'flex', position: 'relative', width: 520, height: 520, alignItems: 'center', justifyContent: 'center' }}>
        <img src={svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="520" height="520" viewBox="0 0 160 160">${s.rings}</svg>`)} width={520} height={520} style={{ position: 'absolute', top: 0, left: 0 }} alt="" />
        {s.mark && <div style={{ display: 'flex', fontFamily: 'D', fontSize: s.mono * 3.25, color: s.ink, letterSpacing: -6 }}>{s.mark}</div>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
        <div style={{ fontFamily: 'D', fontSize: 84, lineHeight: 1, letterSpacing: -3 }}>{latin(b.name, title)}</div>
        <div style={{ fontFamily: 'D', fontSize: 50, marginTop: 14, color: '#bf1420', letterSpacing: -1 }}>{title}</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 40, fontFamily: 'T', fontSize: 34 }}>
          <span>{sub}</span><span style={{ display: 'flex', alignItems: 'center', fontFamily: 'D' }}><img src={MARK('#17120e')} width={42} height={49} style={{ marginRight: 16 }} alt="" />RaajjeBuilds</span>
        </div>
      </div>
    </div>, 1080, 1080, true);
}
