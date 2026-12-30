import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/prose';

export const metadata: Metadata = { title: 'Voting rules', description: 'How voting, ties and badges work on RaajjeBuilds.' };
export default function Rules() {
  return (
    <Prose title="Voting rules">
      <h2>The week</h2>
      <ul><li>New apps go live every Friday at 00:00, Maldives time.</li><li>Voting for that week runs until Thursday 23:59.</li><li>When voting closes, the results are locked and badges are given automatically.</li></ul>
      <h2>Your vote</h2>
      <ul><li>One vote per account for each app. You can vote for as many apps as you like.</li><li>You can take a vote back.</li><li>Builders can’t vote for their own app.</li><li>One person, one account. Please don’t make extra accounts to vote.</li></ul>
      <h2>Ties</h2>
      <p>If two apps finish on the same number, the one that reached that number first wins.</p>
      <h2>After the week</h2>
      <p>You can still vote for any app. Those votes count towards the all-time ranking only. They never change a week that has closed.</p>
      <h2>Badges</h2>
      <ul>
        <li><strong>App of the week, second and third:</strong> the top three when voting closes. An app needs at least one vote.</li>
        <li><strong>Top 10 all time:</strong> updates live. If an app drops out of the ten, the badge goes too.</li>
        <li><strong>First 50:</strong> the first 50 apps we approve. Kept for good.</li>
        <li><strong>Island badge:</strong> for the island the builder chooses to show.</li>
      </ul>
      <h2>Keeping it fair</h2>
      <ul>
        <li>We watch for sudden jumps and groups of brand-new accounts. A person on our team looks before anything is removed.</li>
        <li>We never remove votes just because people share the same Wi-Fi or internet address. Whole families and offices do.</li>
        <li>Accounts made to cheat can be blocked and their votes removed. Offering money or prizes for votes can get an app hidden.</li>
        <li>Winners can never be bought. Any future sponsored spot will be clearly labelled and kept out of the ranking.</li>
      </ul>
      <p>Seen something wrong? Use “Report this app” on the app’s page or <Link href="/contact">write to us</Link>.</p>
    </Prose>
  );
}
