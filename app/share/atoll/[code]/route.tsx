import { ATOLLS, atollPath, byAtoll, COLS, CROWN, crowned, GOLD, heat, ROWS } from '@/lib/atolls';
import { fill } from '@/lib/i18n';
import { en } from '@/lib/i18n/en';
import { draw, MARK, svgUri } from '@/lib/share-image';
import { getRanking } from '@/lib/supabase-public';

export async function GET(_: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params, a = ATOLLS.find((x) => x.slug === code);
  if (!a && code !== 'all') return new Response(null, { status: 404 });
  const by = byAtoll(await getRanking()), n = a ? by[a.code]?.length ?? 0 : 0, t = en.atolls;
  const title = a ? fill(n ? (n === 1 ? t.one : t.many) : t.none, { atoll: a.name, n }) : t.title;
  const map = svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="${Math.round((2160 / ROWS) * COLS)}" viewBox="0 0 ${ROWS} ${COLS}">${ATOLLS.map((x) => {
    const mine = x.code === a?.code, c = mine && !n ? '#ffffff' : heat(by[x.code]?.length ?? 0);
    return `<g opacity="${a && !mine ? 0.5 : 1}"><path d="${atollPath(x, true, 0.22)}" fill="#121416"/><path d="${atollPath(x, true)}" fill="${c}" stroke="${c}" stroke-width=".14" stroke-linejoin="round"/></g>`;
  }).join('')}</svg>`);
  const king = a && crowned(by) === a.code;
  return draw(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#2a2d31', color: '#fff', padding: '56px 60px', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', fontFamily: 'D', fontSize: title.length > 26 ? 92 : title.length > 18 ? 88 : 112, lineHeight: 1, letterSpacing: -3, alignItems: 'flex-start', justifyContent: 'space-between' }}><div style={{ display: 'flex', maxWidth: king ? 860 : 1080 }}>{title}</div>{king && <img src={svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="350" height="200" viewBox="0 0 7 4"><path d="${CROWN}" fill="${GOLD}"/></svg>`)} width={175} height={100} alt="" />}</div>
      <img src={map} width={1080} height={Math.round((1080 / ROWS) * COLS)} alt="" />
      <div style={{ display: 'flex', alignItems: 'center', fontFamily: 'D', fontSize: 38 }}><img src={MARK} width={60} height={60} style={{ marginRight: 18 }} alt="" />RaajjeBuilds</div>
    </div>, 1200, 630);
}
