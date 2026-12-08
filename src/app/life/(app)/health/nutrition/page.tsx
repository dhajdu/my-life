import type { Metadata } from 'next';
import Link from 'next/link';
import { requireOwner } from '@/lib/life/auth';
import { PageHeader, buttonClass } from '@/components/life/ui';
import { DaySummary } from '@/components/life/nutrition/DaySummary';
import { MealSection } from '@/components/life/nutrition/MealSection';
import { TargetForm } from '@/components/life/nutrition/TargetForm';
import { isDateKey, nextDay, prevDay } from '@/lib/life/journal';
import { formatDate, localToday } from '@/lib/life/metrics';
import { MEALS, earnBack, getDay, getSeries, signPhotos } from '@/lib/life/nutrition';
import { NutritionNav } from '@/components/life/nutrition/NutritionNav';

export const metadata: Metadata = { title: 'Nutrition', robots: { index: false, follow: false } };

const BASE = '/life/health/nutrition';

const WHOOP_NOTE: Record<string, string> = {
  ok: 'Synced with Whoop.',
  error: 'The Whoop sync failed. The last good data is still shown.',
  off: 'Whoop is not connected. Connect it under Sources.',
};

// Today (wireframe A): calories left, macros, and the day's log by meal.
export default async function NutritionPage({ searchParams }: { searchParams: Promise<{ date?: string | string[]; whoop?: string }> }) {
  const { supabase } = await requireOwner();
  const sp = await searchParams;
  const today = localToday();
  const date = typeof sp.date === 'string' && isDateKey(sp.date) && sp.date <= today ? sp.date : today;
  const day = await getDay(supabase, date);
  const [series, photos] = await Promise.all([getSeries(supabase, date, date), signPhotos(supabase, day.rows)]);
  const earned = day.target?.earn_back_exercise ? earnBack(series.workout, date) : null;
  // Whoop's whole-day burn (resting included); today's is still counting.
  const burnedPoint = series.burn.find((p) => p.date === date);
  const burned = burnedPoint ? Math.round(burnedPoint.value) : null;
  const href = (d: string) => (d === today ? BASE : `${BASE}?date=${d}`);
  const addHref = (meal: string) => `${BASE}/add?meal=${meal}${date === today ? '' : `&date=${date}`}`;
  const when = date === today ? 'Today' : formatDate(date, { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Nutrition"
        subtitle={date === today ? undefined : formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <NutritionNav current="today" />
            <Link href={href(prevDay(date))} className={buttonClass} aria-label="Previous day">‹</Link>
            {date !== today && <Link href={href(today)} className={buttonClass}>Today</Link>}
            {date < today && <Link href={href(nextDay(date))} className={buttonClass} aria-label="Next day">›</Link>}
            <form action="/api/life/whoop/sync" method="post">
              <button className={buttonClass} type="submit">Sync Whoop</button>
            </form>
          </div>
        }
      />
      {typeof sp.whoop === 'string' && WHOOP_NOTE[sp.whoop] && <p className="mb-4 text-sm text-muted">{WHOOP_NOTE[sp.whoop]}</p>}
      <div className="space-y-4">
        <DaySummary totals={day.totals} target={day.target} whenLabel={when} earned={earned} burned={burned} burnedSoFar={date === today} />
        {MEALS.map((m) => (
          <MealSection key={m} meal={m} rows={day.byMeal[m]} photos={photos} addHref={addHref(m)} date={date} />
        ))}
        <TargetForm target={day.target} open={!day.target} />
      </div>
    </div>
  );
}
