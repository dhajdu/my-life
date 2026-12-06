// Medical, as /life/health/medical: the latest blood panel with every marker
// against its range, and the medical record (surgeries,
// injuries, lab panels) with attached documents. All under RLS; the shaping is
// shared with the web (src/lib/life/shared/labs.ts, records.ts).
import { supabase } from "@/auth/supabase";
import { LAB_METRIC_SELECT, LAB_ROW_SELECT, assembleLabs, panelDatesOf, sortLabMetrics, type LabMetric, type LabRow, type Labs } from "@shared/labs";
import { MEDICAL_KINDS } from "@shared/records";
import { getLongGoals } from "./goals";

export type MedicalRecord = { id: string; kind: string; title: string; started_on: string | null; ended_on: string | null; date_precision: string; notes: string | null };
export type LabGoal = { metricSlug: string; target: number };
export type Medical = { labs: Labs; goals: LabGoal[]; records: MedicalRecord[]; docByRecord: Map<string, string> };

// The same two round trips as the web's getLabs (src/lib/life/labs.ts).
async function getLabs(): Promise<Labs> {
  const db = supabase();
  const empty: Labs = { readings: [], panelDate: null, retest: null, report: null, rows: [], panelDates: [] };
  const [mRes, datesRes] = await Promise.all([
    db.from("metrics").select(LAB_METRIC_SELECT).eq("sources.slug", "lab"),
    db.from("lab_results").select("tested_on").order("tested_on", { ascending: false }),
  ]);
  if (mRes.error) throw new Error(mRes.error.message);
  const metrics = sortLabMetrics((mRes.data ?? []) as unknown as LabMetric[]);
  const panelDates = panelDatesOf((datesRes.data ?? []) as { tested_on: string }[]);
  const panelDate = panelDates[0] ?? null;
  if (metrics.length === 0) return { ...empty, panelDates };

  const [rowsRes, docRes, labRowsRes] = await Promise.all([
    db.from("measurements").select("metric_id, measured_on, value").in("metric_id", metrics.map((m) => m.id)).order("measured_on", { ascending: false }),
    panelDate ? db.from("documents").select("id, title").eq("doc_date", panelDate).order("created_at", { ascending: false }).limit(1).maybeSingle() : Promise.resolve({ data: null }),
    panelDate ? db.from("lab_results").select(LAB_ROW_SELECT).eq("tested_on", panelDate).order("sort_order") : Promise.resolve({ data: [] }),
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

export async function getMedical(): Promise<Medical> {
  const db = supabase();
  const [labs, goals, recordsRes] = await Promise.all([
    getLabs(),
    getLongGoals(),
    db.from("records").select("id, kind, title, started_on, ended_on, date_precision, notes").in("kind", MEDICAL_KINDS).order("started_on", { ascending: false, nullsFirst: false }),
  ]);
  if (recordsRes.error) throw new Error(recordsRes.error.message);
  const records = (recordsRes.data ?? []) as MedicalRecord[];
  const { data: links } = records.length
    ? await db.from("links").select("from_id, to_id").eq("from_type", "records").eq("to_type", "documents").eq("relation", "attached").in("from_id", records.map((r) => r.id))
    : { data: [] };

  return {
    labs,
    goals: goals.filter((g) => g.status === "open" && g.metric && g.target_value !== null).map((g) => ({ metricSlug: g.metric!.slug, target: Number(g.target_value) })),
    records,
    docByRecord: new Map(((links ?? []) as { from_id: string; to_id: string }[]).map((l) => [l.from_id, l.to_id])),
  };
}
