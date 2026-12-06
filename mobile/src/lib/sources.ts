// Sources, as /life/sources: the enabled feeds and the last 20 workflow runs,
// read directly under RLS, plus Whoop's connection, which the site checks
// with its service key (/api/life/sources) and reports as yes or no.
import { supabase } from "@/auth/supabase";
import { api } from "@/lib/api";
import type { RunRow, SourceRow } from "@shared/sources";

export { ago, sourceState, type RunRow, type SourceRow } from "@shared/sources";

export type Whoop = { configured: boolean; connected: boolean; account_email: string | null };

export async function loadSources(): Promise<{ sources: SourceRow[]; runs: RunRow[]; whoop: Whoop | null; whoopError: string | null; now: number }> {
  const db = supabase();
  const [sources, runs, whoop] = await Promise.all([
    db.from("sources").select("id, slug, name, method, cadence, enabled, last_run_at, last_status").eq("enabled", true).order("name"),
    db.from("workflow_runs").select("id, workflow, started_at, finished_at, status, items_in, items_out, error").order("started_at", { ascending: false }).limit(20),
    api<{ whoop: Whoop }>("/api/life/sources", {}).then(
      (r) => ({ whoop: r.whoop, error: null }),
      (e: unknown) => ({ whoop: null, error: e instanceof Error ? e.message : String(e) })
    ),
  ]);
  if (sources.error) throw new Error(sources.error.message);
  if (runs.error) throw new Error(runs.error.message);
  return { sources: (sources.data ?? []) as SourceRow[], runs: (runs.data ?? []) as RunRow[], whoop: whoop.whoop, whoopError: whoop.error, now: Date.now() };
}
