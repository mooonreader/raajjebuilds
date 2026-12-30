import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/prose';

export const metadata: Metadata = { title: 'Voting rules', description: 'How voting and badges work on RaajjeBuilds.' };
export default function Rules() {
  return (
    <Prose title="Voting rules">
      <h2>Going live</h2>
      <p>We check each app by hand. Once it’s approved, it’s live and people can vote for it. Yes, there are rules. Somebody always has a cousin with forty phones.</p>
      <p><strong>Spotted apps</strong> are ones our team found online. The small i on the app’s page says where, and lets the builder claim it or ask us to take it down.</p>
      <h2>Your vote</h2>
      <ul><li>Voting never closes. Apps get better, so a vote can come any time.</li><li>One vote per account for each app. You can vote for as many apps as you like.</li><li>You can take a vote back.</li><li>Builders can’t vote for their own app. We know you love it.</li><li>One person, one account. Please don’t make extra accounts to vote. We do check, and it’s embarrassing for everyone.</li></ul>
      <h2>The order</h2>
      <p>Most votes first. If two apps have the same number, the one that got there first goes higher.</p>
      <h2 id="month">App of the month</h2>
      <ul>
        <li>When a month ends (midnight, Maldives time), the ten apps that got the most new votes that month go on a shortlist. January also counts votes from before launch day.</li>
        <li>The RaajjeBuilds team scores each of them out of 10 for creativity, the idea, how useful it is, and how well it’s made.</li>
        <li>Votes decide who gets on the shortlist. Our scores then decide the winner.</li>
        <li>A tie goes to the app with more votes that month, then to the one that got there first.</li>
        <li>A Spotted app can get votes, but its builder has to claim it before the month ends to be on the shortlist.</li>
        <li>We remove fake votes first, then announce the winner here. An app can win once, so others get a turn.</li>
        <li>If someone on our team built an app, they don’t score it. They may stand nearby and look hopeful.</li>
      </ul>
      <h2 id="prize">The January prize</h2>
      <ul>
        <li>January’s app of the month gets 1 month of Claude Pro, free, for its builder. We contact them by the email they signed in with.</li>
        <li>Claude is for people 18 or older, so the person who receives it needs to be too.</li>
        <li>The RaajjeBuilds team pays for this. Anthropic, the company that makes Claude, isn’t involved.</li>
      </ul>
      <h2>Badges</h2>
      <ul>
        <li><strong>App of the month:</strong> kept for good, with the month on it.</li>
        <li><strong>Top 10:</strong> updates live. If an app drops out of the ten, the badge goes too.</li>
        <li><strong>Island badge:</strong> for the island the builder chooses to show.</li>
      </ul>
      <h2>Keeping it fair</h2>
      <ul>
        <li>We watch for sudden jumps and groups of brand-new accounts. A person on our team looks before anything is removed.</li>
        <li>We never remove votes just because people share the same Wi-Fi or internet address. Whole families and offices do.</li>
        <li>Accounts made to cheat can be blocked and their votes removed. Offering money or prizes for votes can get an app hidden.</li>
      </ul>
      <p>Seen something wrong? Use “Report this app” on the app’s page or <Link href="/contact">write to us</Link>.</p>
    </Prose>
  );
}
