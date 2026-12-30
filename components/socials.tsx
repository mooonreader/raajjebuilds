import { SOCIALS } from '@/lib/types';

export function Socials({ s }: { s: Partial<Record<string, string>> }) {
  return <ul className="flex flex-wrap gap-x-5">{SOCIALS.filter((k) => s[k]).map((k) => <li key={k}><a className="link flex min-h-11 items-center font-semibold" href={s[k]} target="_blank" rel="noopener noreferrer nofollow ugc">{k === 'x' ? 'X' : k[0].toUpperCase() + k.slice(1)}</a></li>)}</ul>;
}
