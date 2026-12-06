// Bloodwork with no server imports, shared by the website (src/lib/life/labs.ts
// re-exports it, components/life/health/Bloodwork.tsx draws it) and the iPhone
// app. Lab metrics come from the `lab` source, each with a reference range on
// the metric row, read as the latest reading plus the one before it.
import type { Direction } from './format';
import type { DailyPoint } from './metrics-math';

export type LabMetric = {
  id: string;
  slug: string;
  name: string;
  unit: string | null;
  direction: Direction;
  ref_low: number | null;
  ref_high: number | null;
  ref_note: string | null;
};

export type Band = 'in' | 'out';

export type LabReading = {
  metric: LabMetric;
  latest: DailyPoint | null;
  previous: DailyPoint | null;
  band: Band | null;
  series: DailyPoint[]; // every reading, oldest first
};

export type LabRow = {
  id: string;
  category: string;
  panel: string | null;
  analyte: string;
  value: number | string | null;
  value_text: string | null;
  unit: string | null;
  ref_text: string | null;
  flag: 'normal' | 'low' | 'high' | 'abnormal';
  sort_order: number;
};

export type Labs = {
  readings: LabReading[];
  panelDate: string | null;
  retest: { from: string; to: string } | null; // 30 to 60 days after the panel, to see medicine and diet changes land
  report: { id: string; title: string | null } | null;
  rows: LabRow[]; // every analyte of the latest panel, in report order
  panelDates: string[]; // every panel on file, newest first
};

export const LAB_METRIC_SELECT = 'id, slug, name, unit, direction, ref_low, ref_high, ref_note, sources!inner(slug)';
export const LAB_ROW_SELECT = 'id, category, panel, analyte, value, value_text, unit, ref_text, flag, sort_order';

export function bandOf(m: Pick<LabMetric, 'ref_low' | 'ref_high'>, v: number): Band {
  if (m.ref_low !== null && v < Number(m.ref_low)) return 'out';
  if (m.ref_high !== null && v > Number(m.ref_high)) return 'out';
  return 'in';
}

export function rangeLabel(m: Pick<LabMetric, 'ref_low' | 'ref_high' | 'unit'>): string {
  const lo = m.ref_low === null ? null : Number(m.ref_low);
  const hi = m.ref_high === null ? null : Number(m.ref_high);
  if (lo !== null && hi !== null) return `${lo} to ${hi}`;
  if (hi !== null) return `under ${hi}`;
  if (lo !== null) return `${lo} and up`;
  return '';
}

// Retest window after a panel, in days: long enough for medicine and diet to show.
export const RETEST_DAYS: [number, number] = [30, 60];

const ORDER = ['hba1c', 'glucose_fasting', 'ldl', 'cholesterol_total', 'triglycerides', 'hdl', 'hs_crp', 'egfr', 'vitamin_d'];

export function sortLabMetrics(metrics: LabMetric[]): LabMetric[] {
  return metrics.sort((a, b) => {
    const ia = ORDER.indexOf(a.slug);
    const ib = ORDER.indexOf(b.slug);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib) || a.name.localeCompare(b.name);
  });
}

export function panelDatesOf(rows: { tested_on: string }[]): string[] {
  return [...new Set(rows.map((r) => r.tested_on))];
}

function plusDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// The readings per metric from measurement rows ordered newest first.
export function assembleLabs(input: {
  metrics: LabMetric[];
  panelDates: string[];
  measurements: { metric_id: string; measured_on: string; value: number | string }[];
  report: { id: string; title: string | null } | null;
  rows: LabRow[];
}): Labs {
  const { metrics, panelDates, measurements, report, rows } = input;
  const panelDate = panelDates[0] ?? null;
  const byMetric = new Map<string, DailyPoint[]>();
  for (const r of measurements) {
    const list = byMetric.get(r.metric_id) ?? [];
    list.push({ date: r.measured_on, value: Number(r.value) });
    byMetric.set(r.metric_id, list);
  }

  const readings: LabReading[] = metrics.map((metric) => {
    const points = byMetric.get(metric.id) ?? []; // newest first
    const [latest = null, previous = null] = points;
    return { metric, latest, previous, band: latest ? bandOf(metric, latest.value) : null, series: [...points].reverse() };
  });

  return {
    readings,
    panelDate,
    retest: panelDate ? { from: plusDays(panelDate, RETEST_DAYS[0]), to: plusDays(panelDate, RETEST_DAYS[1]) } : null,
    report,
    rows,
    panelDates,
  };
}

// Display helpers for the panel.

// Lab values keep the lab's precision (6.63, not 6.6).
export const labFmt = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 3 });

export const LAB_CATEGORY: Record<string, string> = {
  hematology: 'Hematology',
  hba1c: 'HbA1c',
  biochemistry: 'Biochemistry',
  lipids: 'Lipids',
  liver: 'Liver',
  inflammation: 'Inflammation',
  iron: 'Iron',
  immunology: 'Immunology',
  hormones: 'Hormones',
  vitamins: 'Vitamins',
  urine: 'Urine',
};

export const LAB_FLAG: Record<LabRow['flag'], string> = { normal: '', low: 'Low', high: 'High', abnormal: 'Abnormal' };

// The retest line under the panel, or null when there is no panel.
export function retestLabel(retest: Labs['retest'], today: string, short: (d: string) => string): string | null {
  if (!retest) return null;
  if (retest.to < today) return 'Retest overdue';
  if (retest.from <= today) return `Retest window open until ${short(retest.to)}`;
  return `Retest ${short(retest.from)} to ${short(retest.to)}`;
}
