import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/prose';

export const metadata: Metadata = { title: 'About', description: 'Why RaajjeBuilds exists and who it is for.' };
export default function About() {
  return (
    <Prose title="Raajje builds. Now you can see it.">
      <p>Here’s how a Maldivian app usually launches. Somebody builds it at 2am, sends it to one Viber group, gets four thumbs up and a “nice bro”, and it’s never seen again. RaajjeBuilds gives those apps one place to live, so people can find them.</p>
      <p>It’s made for the community. You put your app here, people try it, and they vote for it if they like it. Nothing expires, which is more than we can say for the milk in the fridge.</p>
      <h2>Who can add an app</h2>
      <p>Anyone who made something and wants people to use it: students, freelancers, teams, companies. Big or small, finished or held together with tape. It should be made by Maldivians or made in the Maldives, and you need to have built it or have permission to post it.</p>
      <p>We also add apps we come across, and mark them “Spotted”. We’re not affiliated with them. If one is yours, tap the small i on its page to claim it, or message us and we’ll take it down.</p>
      <h2>What it costs</h2>
      <p>Nothing. Adding an app is free and so is voting. There’s no premium plan, no “contact sales”, and no sales.</p>
      <h2>Who runs it</h2>
      <p>The RaajjeBuilds team. We said “somebody should make this” one time too many.</p>
      <p><Link href="/submit">Add your app</Link> or <Link href="/contact">write to us</Link>.</p>
    </Prose>
  );
}
