import 'server-only';
import type { Db } from './metrics';
import { LAB_METRIC_SELECT, LAB_ROW_SELECT, assembleLabs, panelDatesOf, sortLabMetrics, type LabMetric, type LabRow, type Labs } from './shared/labs';

// Bloodwork: metrics from the `lab` source, each with a reference range on the
// metric row, read as the latest reading plus the one before it. Types, ranges
// and the assembly moved to ./shared/labs so the iPhone app reads them the same way.
export { RETEST_DAYS, bandOf, rangeLabel, type Band, type LabMetric, type LabReading, type LabRow, type Labs } from './shared/labs';

// Two round trips: the lab metrics (joined to their source) and the panel
// dates first, then the readings, the latest report and its rows together.
export async function getLabs(db: Db): Promise<Labs> {
  const empty: Labs = { readings: [], panelDate: null, retest: null, report: null, rows: [], panelDates: [] };

  const [mRes, datesRes] = await Promise.all([
    db.from('metrics').select(LAB_METRIC_SELECT).eq('sources.slug', 'lab'),
    db.from('lab_results').select('tested_on').order('tested_on', { ascending: false }),
  ]);
  if (mRes.error) throw new Error(mRes.error.message);
  const metrics = sortLabMetrics((mRes.data ?? []) as unknown as LabMetric[]);
  const panelDates = panelDatesOf((datesRes.data ?? []) as { tested_on: string }[]);
  const panelDate = panelDates[0] ?? null;
  if (metrics.length === 0) return { ...empty, panelDates };

  const [rowsRes, docRes, labRowsRes] = await Promise.all([
    db
      .from('measurements')
      .select('metric_id, measured_on, value')
      .in('metric_id', metrics.map((m) => m.id))
      .order('measured_on', { ascending: false }),
    panelDate
      ? db.from('documents').select('id, title').eq('doc_date', panelDate).order('created_at', { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    panelDate
      ? db.from('lab_results').select(LAB_ROW_SELECT).eq('tested_on', panelDate).order('sort_order')
      : Promise.resolve({ data: [] }),
  ]);
  if (rowsRes.error) throw new Error(rowsRes.error.message);

  return assembleLabs({
    metrics,
    panelDates,
    measurements: (rowsRes.data ?? []) as { metric_id: string; measured_on: string; value: number | string }[],
    report: (docRes.data as { id: string; title: string | null } | null) ?? null,
    rows: (labRowsRes.data ?? []) as LabRow[],
  });
}
