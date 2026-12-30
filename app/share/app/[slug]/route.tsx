import { Bands, draw, latin, logoData, MARK } from '@/lib/share-image';
import { getApp } from '@/lib/supabase-public';

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const a = await getApp((await params).slug);
  if (!a) return new Response(null, { status: 404 });
  const logo = await logoData(a.logo, 300), name = latin(a.name, 'New on RaajjeBuilds');
  return draw(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#ffffff', color: '#17120e', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', padding: '64px 64px 0' }}>
        {logo && <img src={logo} width={250} height={250} style={{ borderRadius: 56, border: '5px solid #17120e', marginRight: 48 }} alt="" />}
        <div style={{ display: 'flex', flexDirection: 'column', width: logo ? 770 : 1060 }}>
          <div style={{ fontFamily: 'D', fontSize: name.length > 22 ? 62 : name.length > 12 ? 82 : 108, lineHeight: 1, letterSpacing: -3 }}>{name}</div>
          <div style={{ fontFamily: 'T', fontSize: 38, lineHeight: 1.25, marginTop: 22 }}>{latin(a.tagline)}</div>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '0 64px 30px', fontFamily: 'D', fontSize: 34 }}><img src={MARK('#17120e')} width={42} height={49} style={{ marginRight: 18 }} alt="" />Vote on RaajjeBuilds</div>
        <Bands k={1.3} />
      </div>
    </div>, 1200, 630);
}
