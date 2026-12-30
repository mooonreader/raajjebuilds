import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './env';
import type { Ad, AppDetail, Builder, Card, Home, State } from './types';

// Reads public data only. Pages that use it are cached, so a rush of visitors does not reach the database.
const client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

async function read<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return data as T;
}
export const getHome = () => read<Home>('get_home');
export const getAd = (spot: 'list' | 'app') => read<Ad | null>('get_ad', { p_spot: spot });
export const getState = () => read<State>('site_state');
export const getRanking = (category?: string) => read<Card[]>('get_ranking', { p_category: category ?? null });
export const getApp = (slug: string) => read<AppDetail | null>('get_app', { p_slug: slug });
export const getBuilder = (handle: string) => read<Builder | null>('get_builder', { p_handle: handle });
export const getBadge = (slug: string, kind: string) =>
  read<{ name: string; logo: string; held: boolean; label: string | null } | null>('get_badge', { p_slug: slug, p_kind: kind });
export const isPublicImage = async (path: string) => (await read<string | null>('image_access', { p_path: path })) === 'public';
export const getHealth = () => read<{ db: boolean; errors_last_hour: number; month_overdue: boolean }>('health');
