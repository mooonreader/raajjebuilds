import { draw, latin, logoData, MARK } from '@/lib/share-image';
import { getApp } from '@/lib/supabase-public';

export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const a = await getApp((await params).slug);
  if (!a) return new Response(null, { status: 404 });
  const logo = await logoData(a.logo, 300), name = latin(a.name, 'New on RaajjeBuilds');
  return draw(
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#dfe2e5', color: '#1d2024', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', alignItems: 'center', padding: '64px 64px 0' }}>
        {logo && <img src={logo} width={250} height={250} style={{ borderRadius: 56, marginRight: 48 }} alt="" />}
        <div style={{ display: 'flex', flexDirection: 'column', width: logo ? 770 : 1060 }}>
          <div style={{ fontFamily: 'D', fontSize: name.length > 22 ? 62 : name.length > 12 ? 82 : 108, lineHeight: 1, letterSpacing: -3 }}>{name}</div>
          <div style={{ fontFamily: 'T', fontSize: 38, lineHeight: 1.25, marginTop: 22 }}>{latin(a.tagline)}</div>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', padding: '0 64px 52px', fontFamily: 'D', fontSize: 38 }}><img src={MARK} width={64} height={64} style={{ marginRight: 18 }} alt="" />Vote on RaajjeBuilds</div>
      </div>
    </div>, 1200, 630);
}
