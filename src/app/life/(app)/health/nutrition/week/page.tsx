import type { Metadata } from 'next';
import Link from 'next/link';
import { requireOwner } from '@/lib/life/auth';
import { Card, PageHeader, buttonClass } from '@/components/life/ui';
import { NutritionNav } from '@/components/life/nutrition/NutritionNav';
import { WeekBars } from '@/components/life/nutrition/Charts';
import { isDateKey } from '@/lib/life/journal';
import { addDays, formatDate, localToday, weekStart } from '@/lib/life/metrics';
import { budgetOn, getSeries, getTargets, targetOn } from '@/lib/life/nutrition';

export const metadata: Metadata = { title: 'Nutrition week', robots: { index: false, follow: false } };

const BASE = '/life/health/nutrition';
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

// Week (wireframe D): calories by day against the budget, and averages over logged days.
export default async function WeekPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { supabase } = await requireOwner();
  const sp = await searchParams;
  const today = localToday();
  const thisWeek = weekStart(today);
  const start = typeof sp.week === 'string' && isDateKey(sp.week) ? weekStart(sp.week) : thisWeek;
  const end = addDays(start, 6);
  const [series, targets] = await Promise.all([getSeries(supabase, start, end), getTargets(supabase, end)]);

  const byDate = (pts: { date: string; value: number }[]) => new Map(pts.map((p) => [p.date, p.value]));
  const kcal = byDate(series.kcal), protein = byDate(series.protein);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const future = date > today;
    const b = budgetOn(targets, series.workout, date);
    return { date, label: DOW[i], kcal: future ? null : kcal.get(date) ?? null, budget: future ? null : b.kcal, protein: protein.get(date) ?? null };
  });
  const logged = days.filter((d) => d.kcal !== null && d.kcal > 0);
  const elapsed = days.filter((d) => d.date <= today).length;
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const avgKcal = avg(logged.map((d) => d.kcal!));
  const avgProtein = avg(logged.map((d) => d.protein ?? 0));
  const withBudget = logged.filter((d) => d.budget !== null);
  const net = withBudget.reduce((s, d) => s + (d.kcal! - d.budget!), 0);
  const target = targetOn(targets, end > today ? today : end);
  const avgBudget = avg(withBudget.map((d) => d.budget!));

  const href = (w: string) => (w === thisWeek ? `${BASE}/week` : `${BASE}/week?week=${w}`);
  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Nutrition"
        subtitle={`Week of ${formatDate(start, { month: 'short', day: 'numeric' })}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <NutritionNav current="week" />
            <Link href={href(addDays(start, -7))} className={buttonClass} aria-label="Previous week">‹</Link>
            {start !== thisWeek && <Link href={href(thisWeek)} className={buttonClass}>This week</Link>}
            {start < thisWeek && <Link href={href(addDays(start, 7))} className={buttonClass} aria-label="Next week">›</Link>}
          </div>
        }
      />
      <div className="space-y-4">
        <Card>
          <div className="life-nut-week-head">
            <h2 className="life-card-title">Calories by day</h2>
            {withBudget.length > 0 && (
              <span className={net > 0 ? 'life-nut-over' : 'life-nut-under'}>
                Net {net > 0 ? '+' : '−'}{fmt(Math.abs(net))} kcal vs budget
              </span>
            )}
          </div>
          <WeekBars days={days} />
          <p className="life-nut-note">Bars are food logged; the dashed line is that day&apos;s budget. Magenta means over.</p>
        </Card>
        <Card title="Averages, logged days">
          <dl className="life-nut-avgs">
            <dt>Calories</dt>
            <dd>{avgKcal === null ? '–' : fmt(avgKcal)}{avgBudget !== null ? ` / ${fmt(avgBudget)}` : ''} kcal</dd>
            <dt>Protein</dt>
            <dd>{avgProtein === null ? '–' : fmt(avgProtein)}{target?.protein_g ? ` / ${fmt(target.protein_g)}` : ''} g</dd>
            <dt>Days logged</dt>
            <dd>{logged.length} of {elapsed}</dd>
          </dl>
          {days.map((d) => d.date <= today && (
            <Link key={d.date} href={d.date === today ? BASE : `${BASE}?date=${d.date}`} className="life-nut-dayrow">
              <span>{formatDate(d.date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
              <span>{d.kcal ? `${fmt(d.kcal)} kcal` : 'Not logged'}</span>
            </Link>
          ))}
        </Card>
      </div>
    </div>
  );
}
