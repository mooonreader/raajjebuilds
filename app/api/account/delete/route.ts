import { revalidatePath } from 'next/cache';
import { sameOrigin, serviceClient, sessionClient } from '@/lib/supabase-server';

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'origin' }, { status: 403 });
  const session = await sessionClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) return Response.json({ error: 'login' }, { status: 401 });
  const service = serviceClient(), bucket = service.storage.from('images');
  const appId = new URL(request.url).searchParams.get('app');
  if (appId) {
    // One app only.
    const { data: files, error } = await session.rpc('delete_my_app', { p_id: appId });
    if (error || !files) return Response.json({ error: 'not_found' }, { status: 404 });
    await bucket.remove(files as string[]);
  } else {
    for (;;) {
      const { data } = await bucket.list(user.id, { limit: 100 });
      if (!data?.length) break;
      const { error } = await bucket.remove(data.map((f) => `${user.id}/${f.name}`));
      if (error) throw new Error(`delete images: ${error.message}`);
    }
    const { error } = await service.auth.admin.deleteUser(user.id);
    if (error) throw new Error(`delete account: ${error.message}`);
    await session.auth.signOut({ scope: 'local' });
  }
  revalidatePath('/', 'layout');
  return Response.json({ ok: true });
}
