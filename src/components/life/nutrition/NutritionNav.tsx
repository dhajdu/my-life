import Link from 'next/link';

const BASE = '/life/health/nutrition';
const VIEWS = [
  ['today', 'Today', BASE],
  ['week', 'Week', `${BASE}/week`],
  ['trend', 'Trend', `${BASE}/trend`],
] as const;

// Today · Week · Trend.
export function NutritionNav({ current }: { current: (typeof VIEWS)[number][0] }) {
  return (
    <nav className="life-seg" aria-label="Nutrition views">
      {VIEWS.map(([k, label, href]) => (
        <Link key={k} href={href} aria-current={k === current ? 'page' : undefined}>{label}</Link>
      ))}
    </nav>
  );
}
