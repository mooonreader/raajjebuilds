import Link from 'next/link';
import { en } from '@/lib/i18n/en';
export default function NotFound() { const t = en.notFound; return <div className="wrap py-20"><h1 className="text-5xl">{t.title}</h1><p className="mt-4 text-lg">{t.body}</p><Link className="btn btn-ink mt-7" href="/">{t.home}</Link></div>; }
