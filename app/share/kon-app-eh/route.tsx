import { draw, MARK } from '@/lib/share-image';
export const revalidate = 86400;
export const GET = () => draw(
  <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', background: '#ffc310', color: '#17120e', justifyContent: 'space-between', padding: 60 }}>
    <div style={{ display: 'flex', alignItems: 'center', fontFamily: 'D', fontSize: 40 }}><img src={MARK('#17120e')} width={54} height={63} style={{ marginRight: 22 }} alt="" />RaajjeBuilds</div>
    <div style={{ display: 'flex', fontFamily: 'D', fontSize: 210, lineHeight: 0.84, letterSpacing: -10 }}>Kon App Eh?</div>
  </div>, 1200, 630, false, 86400);
