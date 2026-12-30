import type { Metadata } from 'next';
import { Account } from '@/components/account';

export const metadata: Metadata = { title: 'My account', robots: { index: false } };
export default function Page() { return <div className="wrap max-w-3xl! py-10 md:py-16"><Account /></div>; }
