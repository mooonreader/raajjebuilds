import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/prose';
import { CONTACT_EMAIL } from '@/lib/env';

export const metadata: Metadata = { title: 'Contact', description: 'Reach the RaajjeBuilds team.' };
export default function Contact() {
  return (
    <Prose title="Talk to us">
      {CONTACT_EMAIL && <p><a className="display text-2xl md:text-4xl" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>}
      <p>Write in English or Dhivehi. We’re a small team, so give us a day or two. You won’t get a ticket number, just a person.</p>
      <ul><li>To change an app that is already live, send us its name and what to fix.</li><li>To claim a “Spotted” app or have it taken down, tap the small i on its page, or email us its name.</li><li>To report an app, the “Report this app” link on its page is fastest.</li><li>To delete your data, use <Link href="/account">My account</Link>.</li></ul>
    </Prose>
  );
}
