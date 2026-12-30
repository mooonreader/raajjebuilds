'use client';
import { useState } from 'react';
import { fill } from '@/lib/i18n';
import { useSite } from './providers';

export function VoteButton({ app, votes, scope, big }: { app: { id: string; name: string }; votes: number; scope: 'week' | 'all'; big?: boolean }) {
  const { t, me, vote, results, toast } = useSite();
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState(false);
  const r = results[app.id];
  const voted = r ? r.voted : !!me?.voted.includes(app.id);
  const own = !!me?.owns.includes(app.id);
  const n = r ? (scope === 'week' ? r.week_votes : r.votes) : votes;
  return (
    <div className="relative z-10 flex shrink-0 flex-col items-center gap-1">
      <button type="button" aria-pressed={voted} aria-disabled={own} disabled={busy} className={`lid num ${big ? 'big' : ''} ${pop ? 'pop' : ''} ${n > 999 ? 'many' : ''}`}
        aria-label={`${fill(voted ? t.vote.undo : t.vote.up, { app: app.name })}. ${n} ${n === 1 ? t.vote.one : t.vote.votes}`}
        onAnimationEnd={(e) => e.target === e.currentTarget && setTimeout(() => setPop(false), 500)}
        onClick={async () => {
          if (own) return toast(t.vote.own);
          setBusy(true);
          if (await vote(app, !voted) && !voted) setPop(true);
          setBusy(false);
        }}>
        <i /><i /><i /><b key={n}>{n > 9999 ? `${Math.floor(n / 1000)}k` : n}</b>
      </button>
      <span className="text-sm font-bold" aria-hidden="true">{voted ? t.vote.voted : t.vote.vote}</span>
    </div>
  );
}
