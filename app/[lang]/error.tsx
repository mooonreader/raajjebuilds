'use client';
import { en } from '@/lib/i18n/en';
export default function ErrorPage({ reset }: { reset: () => void }) { const t = en.error; return <div className="wrap py-20"><h1 className="text-5xl">{t.title}</h1><p className="mt-4 text-lg">{t.body}</p><button className="btn btn-ink mt-7" onClick={reset}>{t.retry}</button></div>; }
