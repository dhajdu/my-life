// How `records` rows and the timeline read, with no server imports: shared by
// /life/health/medical, /life/timeline and the iPhone app.
import { formatDate } from './format';

export type RecordDate = { started_on: string | null; date_precision: string; notes?: string | null };

// A record's date at its precision: a year, about a year, a month or a day.
export function recordDate(r: RecordDate): string {
  if (!r.started_on) return 'Date unknown';
  const d = r.started_on;
  if (r.date_precision === 'year') return d.slice(0, 4);
  if (r.date_precision === 'approx') return `About ${d.slice(0, 4)}`;
  if (r.date_precision === 'month') return formatDate(d, { month: 'short', year: 'numeric' });
  return formatDate(d);
}

// The medical record's date: undated rows fall back to "Age 12" or
// "Between ..." at the start of the notes.
export function medicalWhen(r: RecordDate): string {
  if (!r.started_on) return r.notes?.match(/^(Age \d+|Between .+?)(\.|$)/)?.[1] ?? 'Date unknown';
  return recordDate(r);
}

export const MEDICAL_KINDS = ['surgery', 'injury', 'lab', 'diagnosis', 'hospital'];

// Lab notes that only repeat the panel's flags are not shown under the record.
export const showMedicalNote = (notes: string | null) => !!notes && !notes.startsWith('Out of range:') && !notes.startsWith('Everything in range');

// ===== Timeline =====

export const TIMELINE_PAGE = 50;
export type TimelineZoom = 'decade' | 'year' | 'month';

export const TIMELINE_KIND_LABEL: Record<string, string> = {
  journal: 'Journal',
  eo_update: 'EO update',
  learning: 'Learning',
  presentation: 'Presentation',
  note: 'Note',
  trip: 'Trip',
};

export function timelineGroupKey(date: string, zoom: TimelineZoom): string {
  if (zoom === 'decade') return `${date.slice(0, 3)}0`;
  if (zoom === 'year') return date.slice(0, 4);
  return date.slice(0, 7);
}

export function timelineGroupLabel(k: string, zoom: TimelineZoom): string {
  if (zoom === 'decade') return `${k}s`;
  if (zoom === 'year') return k;
  return formatDate(`${k}-01`, { month: 'long', year: 'numeric' });
}

// Year zoom shows one decade, Month zoom one year; no `at` shows everything.
export function timelineWindow(zoom: TimelineZoom, at: string | undefined): { from: string | null; to: string | null } {
  if (at && zoom === 'year') {
    const d = `${at.slice(0, 3)}0`;
    return { from: `${d}-01-01`, to: `${Number(d) + 9}-12-31` };
  }
  if (at && zoom === 'month') return { from: `${at}-01-01`, to: `${at}-12-31` };
  return { from: null, to: null };
}
