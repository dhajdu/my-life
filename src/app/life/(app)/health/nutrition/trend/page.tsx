import type { Metadata } from 'next';
import Link from 'next/link';
import { requireOwner } from '@/lib/life/auth';
import { Card, PageHeader } from '@/components/life/ui';
import { NutritionNav } from '@/components/life/nutrition/NutritionNav';
import { TrendChart } from '@/components/life/nutrition/Charts';
import { addDays, formatDate, localToday } from '@/lib/life/metrics';
import { MIN_ADAPTIVE_DAYS, adaptiveEstimate, getSeries, getTargets, rolling, targetOn } from '@/lib/life/nutrition';

export const metadata: Metadata = { title: 'Nutrition trend', robots: { index: false, follow: false } };

const BASE = '/life/health/nutrition/trend';
const RANGES = { '30': '30 days', '90': '90 days', '365': '1 year' } as const;
const VS = {
  weight: ['Weight', 'kg'],
  burn: ['Whoop burn', 'kcal'],
  strain: ['Strain', 'strain'],
} as const;
type Range = keyof typeof RANGES;
type Vs = keyof typeof VS;
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// Trend (wireframe E): intake beside weight, Whoop burn or strain, and the adaptive estimate of my real daily burn.
export default async function TrendPage({ searchParams }: { searchParams: Promise<{ days?: string; vs?: string }> }) {
  const { supabase } = await requireOwner();
  const sp = await searchParams;
  const range: Range = typeof sp.days === 'string' && sp.days in RANGES ? (sp.days as Range) : '90';
  const vs: Vs = typeof sp.vs === 'string' && sp.vs in VS ? (sp.vs as Vs) : 'weight';
  const today = localToday();
  const from = addDays(today, -Number(range) + 1);
  // The adaptive estimate looks at the last 60 days whatever range is shown.
  const seriesFrom = from < addDays(today, -59) ? from : addDays(today, -59);
  const [series, targets] = await Promise.all([getSeries(supabase, seriesFrom, today), getTargets(supabase, today)]);

  const logged = series.kcal.filter((p) => p.value > 0);
  const kcal = rolling(logged).filter((p) => p.date >= from);
  const other = series[vs].filter((p) => p.date >= from);
  const budget = logged
    .filter((p) => p.date >= from)
    .map((p) => ({ date: p.date, value: targetOn(targets, p.date)?.kcal ?? null }))
    .filter((p): p is { date: string; value: number } => p.value !== null);
  const est = adaptiveEstimate(series.kcal, series.weight, today);
  const target = targetOn(targets, today);
  const inRange = logged.filter((p) => p.date >= from);
  const avgIn = inRange.length ? inRange.reduce((a, p) => a + p.value, 0) / inRange.length : null;

  const href = (r: Range, v: Vs) => `${BASE}?days=${r}&vs=${v}`;
  return (
    <div className="max-w-3xl">
      <PageHeader title="Nutrition" subtitle="Trend" actions={<NutritionNav current="trend" />} />
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <nav className="life-seg" aria-label="Range">
            {(Object.keys(RANGES) as Range[]).map((r) => (
              <Link key={r} href={href(r, vs)} aria-current={r === range ? 'page' : undefined}>{RANGES[r]}</Link>
            ))}
          </nav>
          <nav className="life-seg" aria-label="Compare with">
            {(Object.keys(VS) as Vs[]).map((v) => (
              <Link key={v} href={href(range, v)} aria-current={v === vs ? 'page' : undefined}>{VS[v][0]}</Link>
            ))}
          </nav>
        </div>
        <Card>
          <h2 className="life-card-title">Calories in vs {VS[vs][0].toLowerCase()}</h2>
          {kcal.length === 0 ? (
            <p className="life-nut-empty">No food logged in this range yet.</p>
          ) : (
            <TrendChart kcal={kcal} other={other} otherLabel={VS[vs][0]} otherUnit={VS[vs][1]} budget={budget} />
          )}
          <p className="life-nut-legend">
            <span><i className="is-in" /> calories in (7-day avg)</span>
            <span><i className="is-vs" /> {VS[vs][0].toLowerCase()}{other.length === 0 ? ' (no data)' : ''}</span>
            {budget.length > 0 && <span><i className="is-budget" /> budget</span>}
          </p>
          {avgIn !== null && <p className="life-nut-note">{inRange.length} days logged; average {fmt(avgIn)} kcal on logged days.</p>}
        </Card>
        <Card title="Your real burn">
          {'burn' in est ? (
            <>
              <p className="life-nut-insight">
                Over the last 60 days you averaged <b>{fmt(est.avgIn)} kcal</b> on {est.loggedDays} logged days and your weight moved{' '}
                <b>{est.kgPerWeek > 0 ? '+' : ''}{est.kgPerWeek} kg a week</b>. Your real burn is about <b>{fmt(est.burn)} kcal a day</b>.
              </p>
              {target?.kcal ? (
                <p className="life-nut-note">
                  At your budget of {fmt(target.kcal)} that points to about {Math.round(((target.kcal - est.burn) * 7) / 770) / 10} kg a week. Change the target on the{' '}
                  <Link href="/life/health/nutrition#target">Today page</Link> if that isn&apos;t the rate you want.
                </p>
              ) : (
                <p className="life-nut-note">Set a daily target on the <Link href="/life/health/nutrition#target">Today page</Link> to compare.</p>
              )}
            </>
          ) : (
            <p className="life-nut-note">
              Needs {MIN_ADAPTIVE_DAYS} logged days and weigh-ins two weeks apart in the last 60 days. Still needed: {est.need}. Since {formatDate(est.from)}: {est.loggedDays} logged days.
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
