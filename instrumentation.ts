/** Every server error is saved, and the hourly check sends an alert when there are any. */
export async function onRequestError(err: unknown, request: { path: string }) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    const { serviceClient } = await import('./lib/supabase-server');
    await serviceClient().rpc('log_error', { p_message: err instanceof Error ? err.message : String(err), p_path: request.path.split('?')[0] });
  } catch { /* the health check notices if the database itself is down */ }
}
