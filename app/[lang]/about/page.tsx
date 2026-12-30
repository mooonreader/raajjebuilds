import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/prose';

export const metadata: Metadata = { title: 'About', description: 'Why RaajjeBuilds exists and who it is for.' };
export default function About() {
  return (
    <Prose title="Raajje builds. Now you can see it.">
      <p>Good Maldivian apps often launch quietly and disappear quietly. RaajjeBuilds gives them one place to live, so people can find them.</p>
      <p>It’s made for the community. You put your app here, people try it, and they vote for it if they like it. Keep improving it and it keeps its place. Nothing expires.</p>
      <h2>Who can add an app</h2>
      <p>Anyone who made something and wants people to use it: students, freelancers, teams, companies. Big or small, finished or still rough. It should be made by Maldivians or made in the Maldives, and you need to have built it or have permission to post it.</p>
      <p>We also add apps we come across, and mark them “Spotted”. If one is yours, tap the small i on its page to claim it or have it taken down.</p>
      <h2>What it costs</h2>
      <p>Nothing. Adding an app is free and so is voting.</p>
      <p><Link href="/submit">Add your app</Link> or <Link href="/contact">write to us</Link>.</p>
    </Prose>
  );
}
