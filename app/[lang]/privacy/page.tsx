import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/prose';
import { CONTACT_EMAIL } from '@/lib/env';

export const metadata: Metadata = { title: 'Privacy policy', description: 'What RaajjeBuilds collects, why, and how to delete it.' };
export default function Privacy() {
  return (
    <Prose title="Privacy policy">
      <p className="rounded-lg bg-wash p-4"><strong>Draft.</strong> This describes what the site really does today. It still needs a Maldivian lawyer’s review. Last updated 2 January 2027.</p>
      <p>RaajjeBuilds is run by the RaajjeBuilds team. We try to collect as little as possible. Just browsing needs no account.</p>
      <h2>What we keep, and why</h2>
      <ul>
        <li><strong>When you sign in with Google or GitHub:</strong> they send us your email, name and a link to your profile picture. We use your email to keep your account and to reach you about your app. We don’t show that name, picture or email on the site.</li>
        <li><strong>When you vote:</strong> which app, and when. Your name is never shown next to a vote. Our admins can see votes when they check for cheating.</li>
        <li><strong>When you send an app:</strong> everything you type in the form and the pictures you add. Once approved, this is public, except your contact number, including the builder name, island and social links you choose. We remove hidden details, such as location, from pictures.</li>
        <li><strong>Your contact number, and how you like to be reached:</strong> we ask for these when you send an app, so we can reach you if we have questions about it, want to make a free video for it, or if you win. Only you and our admins can see them. We don’t show them on the site or pass them on, and they go when you delete the app.</li>
        <li><strong>If we spot your app:</strong> its public details, such as its name, link, logo, pictures and the builder name shown with it, and where we found them. We only use what is already public, and take it down if you ask.</li>
        <li><strong>If you claim or ask to remove an app:</strong> what you write, and your account if you’re signed in.</li>
        <li><strong>If you turned on “open to job or internship offers” before we removed it:</strong> that choice. Only our admins can get to it, and we delete it if you ask or when you delete your account.</li>
        <li><strong>If you report an app:</strong> what you write, and your account if you’re signed in when you report.</li>
        <li><strong>To stop abuse:</strong> a count of recent actions per account, deleted after two days.</li>
        <li><strong>To see how the site is used:</strong> which pages are opened and for how long, presses on buttons such as vote and share, the site or app you came from, your type of device and your country. We count this ourselves, without your name, account or internet address, and delete it after 90 days. If your browser asks sites not to track you, we don’t count you.</li>
        <li><strong>On your own device:</strong> your sign-in, a draft of your form, an unfinished vote, the day you last came by, and a random number for your current visit that is replaced after 30 quiet minutes. No advertising or tracking cookies.</li>
      </ul>
      <p>We don’t record your internet address (IP) with your votes. The companies that run our servers and sign-in do keep technical logs that include it, for security.</p>
      <h2>Who helps us run the site</h2>
      <ul><li><strong>Supabase</strong> stores the database, sign-ins and pictures. Our database is in Mumbai, India.</li><li><strong>Vercel</strong> delivers the site from servers around the world.</li><li><strong>Google</strong> or <strong>GitHub</strong> handles sign-in, whichever you choose.</li><li><strong>GitHub</strong> also stores our backups. They are locked with a key only we hold.</li></ul>
      <p>So your information is handled outside the Maldives. We don’t sell it or share it for advertising.</p>
      <h2>How long we keep it</h2>
      <p>Until you delete it, except visit counts, which go after 90 days. Backups are kept for up to 30 days, so deleted information is gone from them within 30 days too.</p>
      <h2>Your choices</h2>
      <ul>
        <li>Delete an app, or your whole account and its data, any time in <Link href="/account">My account</Link>.</li>
        <li>Ask us for a copy of your information, or to fix, limit or stop using it{CONTACT_EMAIL && <>, at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></>}. We answer within one month, for free.</li>
        <li>If someone listed you or your app without asking, tap the small i on its page or tell us, and we’ll remove it.</li>
      </ul>
      <h2>Age</h2><p>You need to be 15 or older to have an account.</p>
      <h2>If something goes wrong</h2><p>If a leak puts your information at risk, we will tell you and the Privacy Commissioner, and aim to report it within 72 hours of finding out.</p>
      <h2>The law</h2><p>The Maldives’ Data Protection Act was ratified on 23 December 2026 and takes effect six months after it is published in the Government Gazette. We are preparing for it now and will update this page as its rules are published.</p>
      <h2>Changes</h2><p>If we change this in a way that matters, we’ll say so on the site first.</p>
    </Prose>
  );
}
