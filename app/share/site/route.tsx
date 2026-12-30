import { Bands, draw, MARK } from '@/lib/share-image';
export const revalidate = 86400;
export const GET = () => draw(
  <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#17120e', color: '#fff', justifyContent: 'space-between' }}>
    <div style={{ display: 'flex', alignItems: 'center', padding: '56px 64px 0', fontFamily: 'D', fontSize: 44, letterSpacing: -1 }}><img src={MARK('#ffffff')} width={60} height={70} style={{ marginRight: 24 }} alt="" />RaajjeBuilds</div>
    <div style={{ display: 'flex', padding: '0 64px 44px', fontFamily: 'D', fontSize: 118, lineHeight: 0.98, letterSpacing: -4 }}>See what Raajje is building.</div>
    <Bands k={1.3} />
  </div>, 1200, 630, false, 86400);
