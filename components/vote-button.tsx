'use client';
import { useState } from 'react';
import { burst } from '@/lib/fun';
import { fill } from '@/lib/i18n';
import { useSite } from './providers';

export function VoteButton({ app, votes, big }: { app: { id: string; name: string }; votes: number; big?: boolean }) {
  const { t, me, vote, results, toast } = useSite();
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState(false);
  const r = results[app.id];
  const voted = r ? r.voted : !!me?.voted.includes(app.id);
  const own = !!me?.owns.includes(app.id);
  const n = r ? r.votes : votes;
  return (
    <div className="relative z-10 flex shrink-0 flex-col items-center gap-2.5">
      <button type="button" aria-pressed={voted} aria-disabled={own} disabled={busy} className={`key vote num ${big ? 'big' : ''} ${pop ? 'pop' : ''} ${n > 999 ? 'many' : ''}`}
        aria-label={`${fill(voted ? t.vote.undo : t.vote.up, { app: app.name })}. ${n} ${n === 1 ? t.vote.one : t.vote.votes}`}
        onAnimationEnd={(e) => setPop(false)}
        onClick={async (e) => {
          const key = e.currentTarget;
          if (own) return toast(t.vote.own);
          setBusy(true);
          if (await vote(app, !voted) && !voted) { setPop(true); burst(key, big ? 22 : 14); }
          setBusy(false);
        }}>
        <b key={n}>{n > 9999 ? `${Math.floor(n / 1000)}k` : n}</b>
      </button>
      <span className="text-sm font-bold" aria-hidden="true">{voted ? t.vote.voted : t.vote.vote}</span>
    </div>
  );
}
