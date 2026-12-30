import type { Metadata } from 'next';
import { SubmitForm } from '@/components/submit-form';

export const metadata: Metadata = { title: 'Launch your app', description: 'Put your app or website in front of the Maldives. Free, and it takes about 3 minutes.' };
export default function Submit() { return <div className="wrap max-w-2xl! py-10 md:py-16"><SubmitForm /></div>; }
