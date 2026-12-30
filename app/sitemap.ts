import { SITE_URL } from '@/lib/env';
import { getRanking } from '@/lib/supabase-public';
export const revalidate = 3600;
export default async function sitemap() { return [...['', '/ranking', '/submit', '/kon-app-eh', '/about', '/rules', '/privacy', '/terms', '/contact'], ...(await getRanking()).map((a) => `/apps/${a.slug}`)].map((p) => ({ url: SITE_URL + p })); }
