import type { Ad } from '@/lib/types';
import type { Dict } from '@/lib/i18n/en';

/** One plain ad, always labelled. rel="sponsored" tells search engines it is paid. */
export function AdSpot({ ad, t }: { ad: Ad; t: Dict }) {
  return (
    <aside aria-label={t.ads.label} className="border-b border-line bg-wash">
      <a href={ad.url || undefined} target="_blank" rel="noopener noreferrer nofollow sponsored" className="wrap flex items-center gap-4 py-5">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {ad.logo ? <img src={`/img/${ad.logo}`} alt="" loading="lazy" className="size-14 shrink-0 rounded-[22%] object-cover" /> : <span className="size-14 shrink-0 rounded-[22%] border-2 border-dashed border-ink" />}
        <span className="min-w-0 grow"><strong className="block break-words text-lg">{ad.business}</strong><span className="block break-words">{ad.line}</span></span>
        <span className="shrink-0 border border-ink px-2 text-sm font-semibold">{t.ads.label}</span>
      </a>
    </aside>
  );
}
