'use client';
import type { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './env';

let client: Promise<SupabaseClient> | undefined;
/** Loaded only when needed, so people who are just browsing download less. */
export const supabase = () => (client ??= import('@supabase/ssr').then((m) => m.createBrowserClient(SUPABASE_URL, SUPABASE_KEY)));
export const hasSession = () => typeof document !== 'undefined' && /(^|;\s*)sb-[^=]*-auth-token/.test(document.cookie);

export type Result = { ok: boolean; error?: string; [k: string]: unknown };
export async function call<T = Result>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (await supabase()).rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}
