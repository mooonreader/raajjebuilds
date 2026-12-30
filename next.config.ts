import type { NextConfig } from 'next';

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
const dev = process.env.NODE_ENV === 'development';
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${supabase}${dev ? ' ws:' : ''}`,
  "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

// Uses the address you set, or the one Vercel gives the project.
const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const site = process.env.NEXT_PUBLIC_SITE_URL || (vercel ? `https://${vercel}` : 'http://localhost:3000');

export default {
  env: { NEXT_PUBLIC_SITE_URL: site },
  poweredByHeader: false,
  outputFileTracingIncludes: { '/share/**': ['./assets/*'], '/embed/**': ['./assets/*'] },
  headers: async () => [{
    source: '/:path*',
    headers: [
      { key: 'Content-Security-Policy', value: csp },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
    ],
  }],
  // Pages live under /en and /dv, but English has no prefix in the address.
  rewrites: async () => ({
    beforeFiles: [],
    afterFiles: [
      { source: '/', destination: '/en' },
      { source: '/:path((?!en(?:/|$)|dv(?:/|$)|api/|auth/|img/|share/|embed/|_next/|[^/]*\\.[a-z]+$).*)', destination: '/en/:path' },
    ],
    fallback: [],
  }),
} satisfies NextConfig;
