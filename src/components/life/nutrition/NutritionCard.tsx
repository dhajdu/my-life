import Link from 'next/link';
import type { Macros, Target } from '@/lib/life/nutrition';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// The Health page's Nutrition card: calories left today and the 7-day average.
export function NutritionCard({ totals, target, earned, avg7, logged7 }: { totals: Macros; target: Target | null; earned: number | null; avg7: number | null; logged7: number }) {
  const budget = target?.kcal ? target.kcal + (earned ?? 0) : null;
  const left = budget === null ? null : budget - totals.kcal;
  return (
    <Link href="/life/health/nutrition" className="life-card life-nut-card">
      <div>
        <p className="life-nut-card-k">Nutrition today</p>
        <p className="life-nut-card-v">
          {left === null ? fmt(totals.kcal) : fmt(Math.abs(left))}
          <small>{left === null ? 'kcal eaten' : left < 0 ? 'kcal over' : 'kcal left'}</small>
        </p>
      </div>
      <p className="life-nut-card-s">
        {avg7 === null ? 'Nothing logged this week' : `7-day avg ${fmt(avg7)} kcal · ${logged7} of 7 days logged`}
      </p>
    </Link>
  );
}
