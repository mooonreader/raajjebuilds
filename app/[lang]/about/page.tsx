import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/prose';

export const metadata: Metadata = { title: 'About', description: 'Why RaajjeBuilds exists and who it is for.' };
export default function About() {
  return (
    <Prose title="Raajje builds. Now you can see it.">
      <p>Good Maldivian apps often launch quietly and disappear quietly. RaajjeBuilds gives them a place to be seen.</p>
      <p>Every Friday, new apps and websites made by Maldivians go live here. People try them, vote for the ones they like, and the top three win badges.</p>
      <h2>Free, for everyone</h2>
      <p>It’s a New Year gift to the public. Launching costs nothing. Voting costs nothing. Nobody can pay to win. If we ever show something sponsored, it will say so clearly and it won’t touch the ranking.</p>
      <h2>Who can launch</h2>
      <p>Anyone who made something and wants people to use it: students, freelancers, teams, companies. Big or small, finished or still rough. It should be made by Maldivians or made in the Maldives, and you need to have built it or have permission to post it.</p>
      <h2>The bands</h2>
      <p>Our look comes from laajehun, the lacquer craft where a piece turns on the lathe while bands of black, red and yellow are laid on one at a time. Patient work, made by hand here for generations. We think building apps belongs in the same story.</p>
      <h2>What’s next</h2>
      <p>We’re making <Link href="/kon-app-eh">RaajjeBuilds: Kon App Eh?</Link>, a series where builders tell their own story.</p>
      <p><Link href="/submit">Launch your app</Link> or <Link href="/contact">write to us</Link>.</p>
    </Prose>
  );
}
