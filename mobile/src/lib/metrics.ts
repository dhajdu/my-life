// Daily values from `measurements`, by metric slug (the same slugs as the website:
// src/lib/life/health.ts). Whoop fills most of them every six hours.
import { supabase } from "@/auth/supabase";
import { addDays, today } from "./dates";

export const SLUG = {
  recovery: "whoop_recovery",
  sleep: "whoop_sleep_hours",
  hrv: "whoop_hrv_ms",
  rhr: "whoop_resting_hr",
  strain: "whoop_strain",
  weight: "weight_kg",
  steps: "steps",
  workouts: "workouts",
  kcalIn: "kcal_in",
} as const;
export type Slug = (typeof SLUG)[keyof typeof SLUG];
export type Point = { date: string; value: number };

// The last `days` days of each slug, oldest first.
export async function series(slugs: Slug[], days = 30): Promise<Record<string, Point[]>> {
  const from = addDays(today(), -days);
  const { data, error } = await supabase()
    .from("measurements")
    .select("measured_on, value, metrics!inner(slug)")
    .in("metrics.slug", slugs)
    .gte("measured_on", from)
    .order("measured_on");
  if (error) throw new Error(error.message);
  const out: Record<string, Point[]> = Object.fromEntries(slugs.map((s) => [s, []]));
  for (const r of (data ?? []) as unknown as { measured_on: string; value: number; metrics: { slug: string } | { slug: string }[] }[]) {
    const slug = Array.isArray(r.metrics) ? r.metrics[0]?.slug : r.metrics.slug;
    if (slug && out[slug]) out[slug].push({ date: r.measured_on, value: Number(r.value) });
  }
  return out;
}

export const last = (p: Point[] | undefined) => (p && p.length ? p[p.length - 1] : null);
export const avg = (p: Point[] | undefined) => (p && p.length ? p.reduce((s, x) => s + x.value, 0) / p.length : null);

// Writes one day's value, replacing what was there.
export async function setValue(slug: Slug, date: string, value: number): Promise<void> {
  const db = supabase();
  const { data: metric, error: mErr } = await db.from("metrics").select("id").eq("slug", slug).single();
  if (mErr || !metric) throw new Error(mErr?.message ?? `No metric ${slug}`);
  const { error } = await db.from("measurements").upsert({ metric_id: metric.id, measured_on: date, value }, { onConflict: "owner_id,metric_id,measured_on" });
  if (error) throw new Error(error.message);
}
