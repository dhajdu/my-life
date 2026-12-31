import {
  CalendarDays, ChartCandlestick, CloudDownload, Dumbbell, Flag, GitCommitVertical, HeartPulse, History, House, IdCard,
  Images, KeyRound, Megaphone, Plane, Presentation, Rocket, Settings, Stethoscope, Sun, Timer,
  TrendingUp, Trophy, UserRound, Users, Utensils, type LucideIcon,
} from 'lucide-react';

// Every /life page the nav reaches. The sidebar draws it the way Rentwest's
// does: the rows that are always there, the pinned pages, then the areas, one
// open at a time. All pages and ⌘K list the same pages.

export type Page = { href: string; label: string; icon: LucideIcon; also?: string[] };
export type Area = { key: string; label: string; icon: LucideIcon; pages: Page[] };

// Goals and its track record are tabs of The One Thing, so they light it.
export const ALWAYS: Page[] = [
  { href: '/life/journal', label: 'Today', icon: Sun },
  { href: '/life/one-thing', label: 'The One Thing', icon: Flag, also: ['/life/goals'] },
  { href: '/life/investments', label: 'Investments', icon: TrendingUp },
  { href: '/life/travel', label: 'Travel', icon: Plane },
];

export const AREAS: Area[] = [
  { key: 'health', label: 'Health', icon: HeartPulse, pages: [
    { href: '/life/health', label: 'Fitness', icon: Dumbbell },
    { href: '/life/health/training', label: 'Training', icon: Timer },
    { href: '/life/health/nutrition', label: 'Food', icon: Utensils },
    { href: '/life/health/medical', label: 'Medical', icon: Stethoscope },
  ] },
  { key: 'eo', label: 'EO', icon: Users, pages: [
    { href: '/life/eo', label: 'Forum', icon: Users },
    { href: '/life/eo/presentations', label: 'Presentations', icon: Presentation },
  ] },
  { key: 'marketing', label: 'Marketing', icon: Megaphone, pages: [
    { href: '/life/marketing', label: 'Overview', icon: Megaphone },
    { href: '/life/marketing/calendar', label: 'Calendar', icon: CalendarDays },
    { href: '/life/marketing/campaigns', label: 'Campaigns', icon: Rocket },
  ] },
  { key: 'settings', label: 'Settings', icon: Settings, pages: [
    { href: '/life/settings', label: 'Profile', icon: UserRound },
    { href: '/life/settings/accounts', label: 'Accounts', icon: KeyRound },
    { href: '/life/settings/addresses', label: 'Addresses', icon: House },
    { href: '/life/settings/ids', label: 'IDs', icon: IdCard },
    { href: '/life/sources', label: 'Sources', icon: CloudDownload },
    { href: '/life/memories', label: 'Memories', icon: Images },
    { href: '/life/timeline', label: 'Timeline', icon: GitCommitVertical },
  ] },
];

export const ALL_PAGES: Page[] = [...ALWAYS, ...AREAS.flatMap((a) => a.pages)];

/** What ⌘K finds besides the nav's pages: the tabs of Investments and The One Thing. */
export const EXTRA_PAGES: (Page & { area: string })[] = [
  { href: '/life/investments/chart', label: 'Chart', icon: ChartCandlestick, area: 'Investments' },
  { href: '/life/goals', label: 'Goals', icon: Trophy, area: 'The One Thing' },
  { href: '/life/goals/record', label: 'Track record', icon: History, area: 'The One Thing' },
];

/** The page the address is on: the longest href it sits under (a journal day lights Today, an EO meeting EO forum). */
export function pageAt(path: string): Page | null {
  let best: { page: Page; len: number } | null = null;
  for (const p of ALL_PAGES) {
    for (const h of [p.href, ...(p.also ?? [])]) {
      if ((path === h || path.startsWith(h + '/')) && (!best || h.length > best.len)) best = { page: p, len: h.length };
    }
  }
  return best?.page ?? null;
}

export function areaOf(href: string | undefined): Area | null {
  return (href && AREAS.find((a) => a.pages.some((p) => p.href === href))) || null;
}

/** Fold cookie: the layout reads it so the first frame is drawn folded or open. */
export const FOLD_COOKIE = 'life-nav-folded';
