import { isPublicImage } from '@/lib/supabase-public';
import { serviceClient, sessionClient } from '@/lib/supabase-server';

/** Images sit in private storage. Live apps' images are cached worldwide; others show only to their owner and admins. */
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join('/');
  if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/.test(path)) return new Response(null, { status: 404 });
  let open = await isPublicImage(path);
  if (!open) {
    const { data } = await (await sessionClient()).rpc('image_access', { p_path: path });
    if (!data) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
    open = data === 'public';
  }
  const { data: file, error } = await serviceClient().storage.from('images').download(path);
  if (error || !file) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(file, {
    headers: { 'Content-Type': 'image/webp', 'Cache-Control': open ? 'public, max-age=86400, s-maxage=604800' : 'private, no-store' },
  });
}
