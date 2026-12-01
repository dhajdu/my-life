import 'server-only';
import { addDays, getDailySeries, getMetrics, type Db, type DailyPoint, type Direction, type MetricDef } from './metrics';

// Health is the foundation. Whoop supplies the daily signals (recovery, sleep,
// strain, HRV, resting HR); weight comes from the journal. Everything here is
// read from `measurements` through the metric slugs below.
export const WHOOP = {
  recovery: 'whoop_recovery',
  sleep: 'whoop_sleep_hours',
  sleepPerf: 'whoop_sleep_performance',
  hrv: 'whoop_hrv_ms',
  rhr: 'whoop_resting_hr',
  strain: 'whoop_strain',
} as const;
export const WEIGHT = 'weight_kg';
export const STEPS = 'steps';

export type Zone = 'green' | 'yellow' | 'red';
export function zone(recovery: number): Zone {
  return recovery >= 67 ? 'green' : recovery >= 34 ? 'yellow' : 'red';
}
export const ZONE_WORD: Record<Zone, string> = { green: 'Recovered', yellow: 'Adequate', red: 'Run down' };

export type HealthStat = {
  key: keyof typeof WHOOP | 'weight' | 'steps';
  name: string;
  unit: string | null;
  direction: Direction;
  last: DailyPoint | null;
  avg7: number | null;
  avg30: number | null;
  points: DailyPoint[];
};

export type Health = {
  stats: Record<HealthStat['key'], HealthStat>;
  recoveryDays: DailyPoint[]; // every recovery reading in range, date ascending
  from: string;
};

const NAMES: Record<HealthStat['key'], string> = {
  recovery: 'Recovery',
  sleep: 'Sleep',
  sleepPerf: 'Sleep performance',
  hrv: 'HRV',
  rhr: 'Resting heart rate',
  strain: 'Day strain',
  weight: 'Weight',
  steps: 'Steps',
};

function mean(points: DailyPoint[]): number | null {
  return points.length ? points.reduce((s, p) => s + p.value, 0) / points.length : null;
}

// `asOf` is the day the readings are for (default today). On today the latest
// reading stands in, since Whoop may not have synced yet; on an earlier day a
// daily signal shows only that day's reading. Weight is sparse, so it always
// shows the latest weigh-in on or before the day. Averages end on `asOf`.
export async function getHealth(db: Db, today: string, days = 90, asOf = today): Promise<Health> {
  const from = addDays(today, -days);
  const metrics = await getMetrics(db);
  const bySlug = new Map(metrics.map((m) => [m.slug, m]));
  const wanted: [HealthStat['key'], string][] = [
    ...(Object.entries(WHOOP) as [keyof typeof WHOOP, string][]),
    ['weight', WEIGHT],
    ['steps', STEPS],
  ];
  const defs = wanted.map(([key, slug]) => [key, bySlug.get(slug)] as [HealthStat['key'], MetricDef | undefined]);
  const ids = defs.map(([, m]) => m?.id).filter((x): x is string => !!x);
  // Weight is sparse, so it gets a longer window than the daily signals.
  const series = await getDailySeries(db, ids, addDays(today, -Math.max(days, 365)), today);

  const stats = {} as Health['stats'];
  for (const [key, m] of defs) {
    const all = m ? (series.get(m.id) ?? []) : [];
    const points = key === 'weight' ? all : all.filter((p) => p.date >= from);
    const upTo = all.filter((p) => p.date <= asOf);
    const latest = upTo[upTo.length - 1] ?? null;
    const last = key === 'weight' || asOf === today ? latest : latest?.date === asOf ? latest : null;
    const last7 = upTo.filter((p) => p.date > addDays(asOf, -7));
    const last30 = upTo.filter((p) => p.date > addDays(asOf, -30));
    stats[key] = {
      key,
      name: NAMES[key],
      unit: m?.unit ?? null,
      direction: m?.direction ?? 'target',
      last,
      avg7: mean(last7),
      avg30: mean(last30),
      points,
    };
  }
  return { stats, recoveryDays: stats.recovery.points, from };
}

// The day in one number, 0 to 100: recovery and sleep performance (both
// already percentages) weigh 40% each, steps toward 10,000 weigh 20%. Any
// signal missing that day drops out and the rest are reweighted.
export const STEP_GOAL = 10000;
export function dayScore(stats: Health['stats']): number | null {
  const parts: [number | undefined, number][] = [
    [stats.recovery.last?.value, 0.4],
    [stats.sleepPerf.last?.value, 0.4],
    [stats.steps.last ? Math.min(100, (stats.steps.last.value / STEP_GOAL) * 100) : undefined, 0.2],
  ];
  const have = parts.filter((p): p is [number, number] => p[0] !== undefined);
  if (!have.length) return null;
  const w = have.reduce((s, [, x]) => s + x, 0);
  return have.reduce((s, [v, x]) => s + v * x, 0) / w;
}

// Short human readings for the strip and the hero.
export function fmtHours(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  return `${hh}h ${String(mm).padStart(2, '0')}m`;
}
