// Sources: is a feed still flowing? Pure, shared by /life/sources and the
// iPhone app's Sources screen.

const HOUR = 3_600_000;
const CADENCE_MS: Record<string, number> = { hourly: HOUR, daily: 24 * HOUR, nightly: 24 * HOUR, weekly: 168 * HOUR, monthly: 744 * HOUR };

export type SourceRow = { id: string; slug: string; name: string; method: string; cadence: string; enabled: boolean; last_run_at: string | null; last_status: string | null };
export type RunRow = { id: string; workflow: string; started_at: string; finished_at: string | null; status: string; items_in: number; items_out: number; error: string | null };

export function ago(iso: string | null, now: number) {
  if (!iso) return 'Never';
  const mins = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs} h ago`;
  return `${Math.round(hrs / 24)} days ago`;
}

// ok: ran on time; warn: errored or overdue (twice its cadence); off: disabled or never run.
export function sourceState(s: SourceRow, now: number): 'ok' | 'warn' | 'off' {
  if (!s.enabled || !s.last_run_at) return 'off';
  if (s.last_status?.startsWith('error')) return 'warn';
  const every = CADENCE_MS[s.cadence];
  if (every && now - new Date(s.last_run_at).getTime() > 2 * every) return 'warn';
  return 'ok';
}
