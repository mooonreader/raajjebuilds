// Signs a local test user in and returns the same cookies the site would set.
import { readFileSync } from 'node:fs';
import { createServerClient } from '@supabase/ssr';
const env = Object.fromEntries(readFileSync('.env.local', 'utf8').split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
export async function cookiesFor(email) {
  let jar = [];
  const c = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { cookies: { getAll: () => jar, setAll: (a) => { jar = a; } } });
  const { error } = await c.auth.signInWithPassword({ email, password: 'local-test-only-1' }); if (error) throw error;
  await new Promise((r) => setTimeout(r, 50));
  return jar.map(({ name, value }) => ({ name, value, domain: 'localhost', path: '/' }));
}
