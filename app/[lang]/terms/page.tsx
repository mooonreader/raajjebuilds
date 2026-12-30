import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/prose';

export const metadata: Metadata = { title: 'Terms', description: 'The simple rules for using RaajjeBuilds.' };
export default function Terms() {
  return (
    <Prose title="Terms">
      <p className="border-2 border-ink bg-wash p-4"><strong>Draft.</strong> Still needs a lawyer’s review. Last updated 30 December 2026.</p>
      <h2>Using the site</h2><ul><li>RaajjeBuilds is free. You need to be 15 or older to have an account.</li><li>Use one account, follow the <Link href="/rules">voting rules</Link>, and don’t try to break or overload the site.</li></ul>
      <h2>Posting an app</h2>
      <ul><li>Only post something you built or have permission to post.</li><li>It must be legal in the Maldives, safe to open, and honest about what it does.</li><li>No scams, malware, hate, adult content, gambling, or other people’s private information.</li><li>Your app and content stay yours. You let us show them on RaajjeBuilds and in posts about it. Delete the app and we stop showing it on the site.</li></ul>
      <h2>Apps we spotted</h2><p>RaajjeBuilds isn’t affiliated with the apps listed here. Some listings are marked “Spotted”. We added those ourselves from public pages, with credit, and their builders haven’t joined or endorsed RaajjeBuilds. Names, logos and pictures belong to their owners. Tap the small i on the listing to claim it or have it taken down, or message us and we’ll take it down. Both are free.</p>
      <h2>What we can do</h2><ul><li>Every app is checked before it appears. We may say no, fix small mistakes, hide an app, remove fake votes or block an account, and we try to explain why.</li></ul>
      <h2>Other people’s apps</h2><p>We look at each link, but we don’t run these apps and can’t promise they are safe, correct or always working. Your deal is with the builder, so use your own judgement before you sign up or pay for anything.</p>
      <h2>Our site</h2><p>We work hard to keep it running, but it comes as it is, and it may change or go down. Badges are recognition and carry no cash value.</p>
      <h2>Law</h2><p>Maldivian law applies.</p>
      <p>See also our <Link href="/privacy">privacy policy</Link>.</p>
    </Prose>
  );
}
