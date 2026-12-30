import { revalidatePath } from 'next/cache';
import { sameOrigin, sessionClient } from '@/lib/supabase-server';

/** After an admin change, refreshes every public page at once. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const { data: me } = await (await sessionClient()).rpc('me');
  if (!me?.admin) return new Response(null, { status: 403 });
  revalidatePath('/', 'layout');
  return Response.json({ ok: true });
}
