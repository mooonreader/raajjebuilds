export type Badge = { kind: BadgeKind; label: string | null };
export type BadgeKind = 'month-winner' | 'top-10' | 'island';
export type Card = {
  id: string; slug: string; name: string; tagline: string; logo: string; category: string; builder: string;
  island: string | null; votes: number; live_since: string; handle: string | null; spotted: boolean; rank?: number;
};
export type State = { submissions_open: boolean; prize_open: boolean; ads_on: boolean; winner: { month: string; name: string; slug: string; builder: string } | null; live_apps: number };
export type Ad = { business: string; line: string; url: string; logo: string };
export type Home = { state: State; apps: Card[]; ad: Ad | null };
export type Socials = Partial<Record<'website' | 'instagram' | 'facebook' | 'x' | 'linkedin' | 'github' | 'tiktok', string>>;
export type AppDetail = Card & {
  url: string; story: string; screenshots: string[]; socials: Socials; badges: Badge[];
  rank: number; source: string | null;
};
export type Builder = { handle: string; name: string; island: string | null; socials: Socials; apps: (Card & { badges: Badge[] })[] };
export type Me = { admin: boolean; blocked: boolean; handle: string | null; voted: string[]; owns: string[] };
export type MyApp = {
  id: string; slug: string | null; name: string; url: string; tagline: string; story: string; category: string; logo: string;
  screenshots: string[]; builder_name: string; socials: Socials; island: string | null; phone: string | null; contact_by: ContactBy[] | null; status: 'pending' | 'approved' | 'rejected' | 'hidden';
  reject_reason: string | null; live: boolean; votes: number; badges: Badge[];
};
export const CATEGORIES = ['business', 'community', 'education', 'entertainment', 'finance', 'food', 'games', 'government', 'health', 'news', 'productivity', 'shopping', 'tools', 'transport', 'travel', 'other'] as const;
export const CONTACT_BY = ['viber', 'whatsapp', 'telegram', 'call', 'sms'] as const;
export type ContactBy = (typeof CONTACT_BY)[number];
export const SOCIALS = ['website', 'instagram', 'facebook', 'x', 'linkedin', 'github', 'tiktok'] as const;
export const REPORT_REASONS = ['scam', 'not-theirs', 'broken', 'offensive', 'privacy', 'other'] as const;
