// Metric maths with no server imports, shared by the website
// (src/lib/life/metrics.ts re-exports it) and the iPhone app.
// Periods are 'YYYY-MM'; dates are 'YYYY-MM-DD'.

export type Aggregation = 'avg' | 'sum' | 'last';

export type DailyPoint = { date: string; value: number };
export type MonthPoint = { period: string; value: number; days: number };

export function aggregate(values: number[], agg: Aggregation): number | null {
  if (values.length === 0) return null;
  if (agg === 'last') return values[values.length - 1];
  const sum = values.reduce((s, v) => s + v, 0);
  return agg === 'sum' ? sum : sum / values.length;
}

// Groups date-ordered daily points into months using the metric's aggregation.
export function toMonthly(points: DailyPoint[], agg: Aggregation): MonthPoint[] {
  const byMonth = new Map<string, number[]>();
  for (const p of points) {
    const k = p.date.slice(0, 7);
    if (!byMonth.has(k)) byMonth.set(k, []);
    byMonth.get(k)!.push(p.value);
  }
  return [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, vals]) => ({ period, value: aggregate(vals, agg)!, days: vals.length }));
}
