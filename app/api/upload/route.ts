import sharp from 'sharp';
import { sameOrigin, serviceClient, sessionClient } from '@/lib/supabase-server';

const MAX = 4_000_000;
/** Opens every picture, checks it really is one, strips hidden data such as location, and saves a small WebP. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'origin' }, { status: 403 });
  const kind = new URL(request.url).searchParams.get('kind');
  if (Number(request.headers.get('content-length') ?? 0) > MAX) return Response.json({ error: 'type' }, { status: 413 });
  const session = await sessionClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) return Response.json({ error: 'login' }, { status: 401 });
  const { data: allowed } = await session.rpc('allow_upload');
  if (!allowed) return Response.json({ error: 'limit' }, { status: 429 });
  const input = Buffer.from(await request.arrayBuffer());
  if (!input.length || input.length > MAX) return Response.json({ error: 'type' }, { status: 413 });
  let out: Buffer;
  try {
    const img = sharp(input, { limitInputPixels: 40_000_000 });
    const { format } = await img.metadata();
    if (!format || !['jpeg', 'png', 'webp'].includes(format)) throw new Error('type');
    out = kind === 'logo'
      ? await img.rotate().resize(512, 512, { fit: 'cover' }).webp({ quality: 82 }).toBuffer()
      : await img.rotate().resize(1200, 1800, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 74 }).toBuffer();
  } catch { return Response.json({ error: 'type' }, { status: 415 }); }
  const path = `${user.id}/${crypto.randomUUID()}.webp`;
  const { error } = await serviceClient().storage.from('images').upload(path, out, { contentType: 'image/webp' });
  if (error) throw new Error(`upload: ${error.message}`);
  return Response.json({ path });
}
