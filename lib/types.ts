export type Badge = { kind: BadgeKind; week: string | null; label: string | null };
export type BadgeKind = 'weekly-1' | 'weekly-2' | 'weekly-3' | 'top-10' | 'first-50' | 'island';
export type Card = {
  id: string; slug: string; name: string; tagline: string; logo: string; category: string; builder: string;
  island: string | null; votes: number; launch_week: string; handle: string | null; rank?: number; week_votes?: number;
};
export type State = {
  first_week: string; new_year: boolean; submissions_open: boolean; first50: number; voting: boolean;
  week: string; starts_at: string; ends_at: string;
};
export type Home = { state: State; apps: Card[]; winners: Card[] };
export type Socials = Partial<Record<'website' | 'instagram' | 'facebook' | 'x' | 'linkedin' | 'github' | 'tiktok', string>>;
export type AppDetail = Card & {
  url: string; story: string; screenshots: string[]; socials: Socials; badges: Badge[];
  week_votes: number; week_open: boolean; week_ends_at: string; week_rank: number | null;
};
export type Builder = { handle: string; name: string; island: string | null; socials: Socials; apps: (Card & { badges: Badge[] })[] };
export type Me = { admin: boolean; blocked: boolean; handle: string | null; voted: string[]; owns: string[] };
export type MyApp = {
  id: string; slug: string | null; name: string; url: string; tagline: string; story: string; category: string; logo: string;
  screenshots: string[]; builder_name: string; socials: Socials; island: string | null; status: 'pending' | 'approved' | 'rejected' | 'hidden';
  reject_reason: string | null; launch_week: string | null; live: boolean; votes: number; badges: Badge[];
};
export const CATEGORIES = ['business', 'community', 'education', 'entertainment', 'finance', 'food', 'games', 'government', 'health', 'news', 'productivity', 'shopping', 'tools', 'transport', 'travel', 'other'] as const;
export const SOCIALS = ['website', 'instagram', 'facebook', 'x', 'linkedin', 'github', 'tiktok'] as const;
export const REPORT_REASONS = ['scam', 'not-theirs', 'broken', 'offensive', 'privacy', 'other'] as const;
