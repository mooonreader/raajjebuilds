import { SITE_URL } from '@/lib/env';
export default function robots() { return { rules: { userAgent: '*', disallow: ['/admin', '/account', '/api/', '/en/'] }, sitemap: `${SITE_URL}/sitemap.xml` }; }
