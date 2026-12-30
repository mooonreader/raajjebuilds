import { draw, MARK } from '@/lib/share-image';
export const revalidate = 86400;
export const GET = () => draw(
  <div style={{ display: 'flex', width: '100%', height: '100%', background: '#dfe2e5', color: '#1d2024', padding: '64px 70px', alignItems: 'center', justifyContent: 'space-between' }}>
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: 640, height: '100%' }}>
      <div style={{ display: 'flex', fontFamily: 'D', fontSize: 46, letterSpacing: -1 }}>RaajjeBuilds</div>
      <div style={{ display: 'flex', fontFamily: 'D', fontSize: 116, lineHeight: 0.98, letterSpacing: -3 }}>See what Raajje is building.</div>
    </div>
    <img src={MARK} width={360} height={360} alt="" />
  </div>, 1200, 630, false, 86400);
