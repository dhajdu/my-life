// The One Thing and Goals, from the same rows as /life/one-thing and /life/goals:
// `goals`, the journal and reference `entries`, `month_reviews`, `areas` and
// `metrics`, all read and written directly under owner RLS. Each write mirrors
// a server action in src/app/life/(app)/goals/actions.ts or the journal's
// setOneThing, so the web and the app keep one format.
import { supabase } from "@/auth/supabase";
import { addDays } from "@/lib/dates";
import {
  clean,
  parseDoing,
  parseHistory,
  parseMonthBlock,
  parseOneThings,
  parseRoutineDay,
  statusOf,
  type HistorySection,
  type MonthBlock,
  type Status,
} from "@life/focus-parse";
import { VISION_TITLE, renderVision, visionFields, type VisionFields } from "@life/vision";
import { entryFields, getEntry, saveDay } from "@/lib/journal";

export { clean, type Status, type VisionFields };

// ===== Dates (as src/lib/life/metrics.ts) =====

export const periodOf = (date: string) => date.slice(0, 7);

export function weekStart(date: string): string {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((dow + 6) % 7));
}

// A week belongs to the month its Thursday falls in.
export function weekOfMonth(monday: string): number {
  return Math.ceil(Number(addDays(monday, 3).slice(8, 10)) / 7);
}

export function monthWeeks(period: string): string[] {
  let monday = weekStart(`${period}-01`);
  if (addDays(monday, 3).slice(0, 7) !== period) monday = addDays(monday, 7);
  const out: string[] = [];
  for (; addDays(monday, 3).slice(0, 7) === period; monday = addDays(monday, 7)) out.push(monday);
  return out;
}

const monthEnd = (p: string) => new Date(Date.UTC(Number(p.slice(0, 4)), Number(p.slice(5, 7)), 0)).toISOString().slice(0, 10);

export const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
export const monthName = (period: string) => new Date(`${period}-01T00:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });

export function formatValue(v: number, unit: string | null): string {
  const digits = Math.abs(v) >= 1000 || unit === "steps" || unit === "kcal" || unit === "count" ? 0 : 1;
  const n = v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  if (!unit || unit === "count") return n;
  return unit === "%" ? `${n}%` : `${n} ${unit}`;
}

// ===== Types =====

export type Track = "health" | "business";
export const TRACKS: { key: Track; label: string }[] = [
  { key: "health", label: "Health" },
  { key: "business", label: "Business" },
];

export type GoalStatus = "open" | "hit" | "missed" | "dropped" | "behind";
export type Horizon = "vision" | "year" | "month" | "week";

export type GoalRow = {
  id: string;
  title: string;
  horizon: Horizon | "30d" | "60d";
  status: GoalStatus;
  due_on: string | null;
  target_value: number | string | null;
  period: string | null;
  focus: boolean;
  track: Track;
  area: { slug: string; name: string } | null;
  metric: { slug: string; name: string; unit: string | null } | null;
};

export const goalStatus = (s: GoalStatus): Status => (s === "dropped" ? "open" : s === "behind" ? "partial" : s);
export const GOAL_WORD: Record<GoalStatus, string> = { open: "On track", behind: "Behind", hit: "Achieved", missed: "Missed", dropped: "Dropped" };

export type Focus = {
  oneThing: { business: string | null; health: string | null; date: string; day: number | null } | null;
  latest: { date: string; day: number | null } | null;
  month: (MonthBlock & { date: string }) | null;
  doing: { items: string[]; date: string } | null;
  history: HistorySection[];
  vision: (VisionFields & { date: string }) | null;
};

export type Area = { id: string; name: string };
export type Metric = { id: string; name: string; unit: string | null };

export type MonthReview = { period: string; headline: string | null; grade_health: string | null; grade_business: string | null };

// ===== Reads (as src/lib/life/focus.ts) =====

type Row = { entry_date: string; title: string | null; body_md: string };

function must<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export async function getFocus(today: string): Promise<Focus> {
  const db = supabase();
  const [recentRes, monthRes, histRes, visionRes] = await Promise.all([
    db.from("entries").select("entry_date, title, body_md").eq("kind", "journal").lte("entry_date", today).order("entry_date", { ascending: false }).limit(10),
    db.from("entries").select("entry_date, title, body_md").eq("kind", "journal").lte("entry_date", today).like("body_md", "%❸%").order("entry_date", { ascending: false }).limit(1),
    db.from("entries").select("entry_date, title, body_md").eq("kind", "reference").ilike("title", "historical").order("entry_date", { ascending: false }).limit(1),
    db.from("entries").select("entry_date, fields").eq("kind", "reference").eq("title", VISION_TITLE).not("fields", "is", null).order("entry_date", { ascending: false }).limit(1),
  ]);
  const recent = (must(recentRes) ?? []) as Row[];
  const latest = recent[0] ? { date: recent[0].entry_date, day: parseRoutineDay(recent[0].title) } : null;

  let oneThing: Focus["oneThing"] = null;
  let doing: Focus["doing"] = null;
  for (const e of recent) {
    if (!oneThing) {
      const things = parseOneThings(e.body_md);
      if (things.business || things.health) oneThing = { ...things, date: e.entry_date, day: parseRoutineDay(e.title) };
    }
    if (!doing) {
      const items = parseDoing(e.body_md);
      if (items.length) doing = { items, date: e.entry_date };
    }
    if (oneThing && doing) break;
  }

  const monthRow = (monthRes.data?.[0] ?? null) as Row | null;
  const block = monthRow ? parseMonthBlock(monthRow.body_md) : null;
  const month = block && monthRow ? { ...block, date: monthRow.entry_date } : null;

  const histRow = (histRes.data?.[0] ?? null) as Row | null;
  const history = histRow ? parseHistory(histRow.body_md).filter((s) => s.lines.length > 0) : [];

  const visionRow = (visionRes.data?.[0] ?? null) as { entry_date: string; fields: Partial<VisionFields> } | null;
  const vision = visionRow ? { ...visionFields(visionRow.fields), date: visionRow.entry_date } : null;

  return { oneThing, latest, month, doing, history, vision };
}

const GOAL_SELECT = "id, title, horizon, status, due_on, target_value, period, focus, track, area:areas(slug, name), metric:metrics(slug, name, unit)";

// Vision and year goals, plus the month goals of `period` and the week goals of `weeks`.
export async function getLongGoals(period?: string, weeks?: string[]): Promise<GoalRow[]> {
  let q = supabase().from("goals").select(GOAL_SELECT).neq("status", "dropped").order("focus", { ascending: false }).order("created_at");
  const parts = ["horizon.in.(vision,year)"];
  if (period) parts.push(`and(horizon.eq.month,period.eq.${period})`);
  if (weeks?.length) parts.push(`and(horizon.eq.week,period.in.(${weeks.join(",")}))`);
  q = parts.length > 1 ? q.or(parts.join(",")) : q.in("horizon", ["vision", "year"]);
  return (must(await q) ?? []) as unknown as GoalRow[];
}

// Every month and week goal before `period`, newest first.
export async function getPastGoals(period: string): Promise<GoalRow[]> {
  const res = await supabase()
    .from("goals")
    .select(GOAL_SELECT)
    .in("horizon", ["month", "week"])
    .lt("period", period)
    .order("period", { ascending: false })
    .order("focus", { ascending: false })
    .order("created_at");
  return (must(res) ?? []) as unknown as GoalRow[];
}

export async function getMonthReviews(): Promise<MonthReview[]> {
  const res = await supabase().from("month_reviews").select("period, headline, grade_health, grade_business").order("period", { ascending: false });
  return (must(res) ?? []) as MonthReview[];
}

export async function getAreasAndMetrics(): Promise<{ areas: Area[]; metrics: Metric[] }> {
  const db = supabase();
  const [a, m] = await Promise.all([db.from("areas").select("id, name").order("sort_order"), db.from("metrics").select("id, name, unit").order("name")]);
  return { areas: (must(a) ?? []) as Area[], metrics: (must(m) ?? []) as Metric[] };
}

// A trip underway today, for the "On the road" card.
export type TripNow = { id: string; title: string; start_on: string; end_on: string | null };
export async function getTripToday(today: string): Promise<TripNow | null> {
  const res = await supabase().from("trips").select("id, title, start_on, end_on").lte("start_on", today).gte("end_on", today).order("start_on", { ascending: false }).limit(1);
  return ((must(res) ?? [])[0] as TripNow | undefined) ?? null;
}

// ===== Writes (as goals/actions.ts) =====

async function check(p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p;
  if (error) throw new Error(error.message);
}

// The One Thing for a week or a month on one track; the previous one stays as an ordinary goal.
export async function setFocusGoal(horizon: "week" | "month", period: string, track: Track, title: string) {
  const t = title.trim();
  if (!t) return;
  const db = supabase();
  await check(db.from("goals").update({ focus: false }).eq("horizon", horizon).eq("period", period).eq("track", track).eq("focus", true));
  await check(
    db.from("goals").insert({ title: t.slice(0, 200), horizon, track, period, focus: true, due_on: horizon === "month" ? monthEnd(period) : addDays(period, 6), status: "open" })
  );
}

export async function addLongGoal(g: { title: string; areaId: string; horizon: Horizon; track: Track; period?: string; metricId?: string | null; target?: string }) {
  const title = g.title.trim();
  if (!title || !g.areaId) throw new Error("A goal needs a title and an area");
  if (g.horizon === "month" && !/^\d{4}-\d{2}$/.test(g.period ?? "")) throw new Error("A month goal needs its month");
  if (g.horizon === "week" && !/^\d{4}-\d{2}-\d{2}$/.test(g.period ?? "")) throw new Error("A week goal needs its Monday");
  const targetRaw = g.metricId ? g.target?.trim() || null : null;
  const target = targetRaw === null ? null : Number(targetRaw);
  if (target !== null && !Number.isFinite(target)) throw new Error("Target must be a number");
  const year = new Date().getUTCFullYear();
  const period = g.period!;
  await check(
    supabase()
      .from("goals")
      .insert({
        area_id: g.areaId,
        title,
        horizon: g.horizon,
        track: g.track,
        metric_id: g.metricId || null,
        target_value: target,
        due_on: g.horizon === "year" ? `${year}-12-31` : g.horizon === "month" ? monthEnd(period) : g.horizon === "week" ? addDays(period, 6) : `${year + 5}-12-31`,
        period: g.horizon === "month" || g.horizon === "week" ? period : null,
        focus: false,
        status: "open",
      })
  );
}

export async function setGoalStatus(id: string, status: GoalStatus) {
  await check(supabase().from("goals").update({ status }).eq("id", id));
}

export async function renameGoal(id: string, title: string) {
  const t = title.trim();
  if (!t) throw new Error("A goal needs a title");
  await check(supabase().from("goals").update({ title: t }).eq("id", id));
}

export async function saveVision(input: { statement: string; values: string; picture: string }, today: string) {
  const fields: VisionFields = {
    statement: input.statement.trim().slice(0, 200),
    values: input.values.split("\n").map((v) => v.trim()).filter(Boolean).slice(0, 20),
    picture: input.picture.trim().slice(0, 20000),
  };
  const row = { fields, body_md: renderVision(fields) };
  const db = supabase();
  const { data: existing } = await db.from("entries").select("id").eq("kind", "reference").eq("title", VISION_TITLE).not("fields", "is", null).limit(1);
  if (existing?.length) {
    await check(db.from("entries").update(row).eq("id", existing[0].id));
  } else {
    const { data: area } = await db.from("areas").select("id").eq("slug", "direction").maybeSingle();
    await check(db.from("entries").insert({ kind: "reference", entry_date: today, title: VISION_TITLE, area_id: area?.id ?? null, ...row }));
  }
}

// ===== Today's One Thing: the journal day (as src/lib/life/journal.ts) =====

// One One Thing (health or business) on `date`; the rest of the day is kept. Empty clears it.
// The journal's own save (src/lib/journal.ts) writes it, so both screens keep one format.
export async function setOneThing(date: string, track: Track, text: string) {
  const current = entryFields(await getEntry(date));
  await saveDay(date, { ...current, [track === "health" ? "one_thing_health" : "one_thing"]: text });
}

// ===== The track record (as src/lib/life/record.ts) =====

export type Tally = { hit: number; partial: number; missed: number; open: number };
export type MonthRecord = { period: string; goals: GoalRow[]; weekGoals: GoalRow[]; lines: string[]; review: MonthReview | null; tally: Tally };

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

function periodForMonthName(name: string, period: string): string | null {
  const idx = MONTHS.indexOf(name.trim().toLowerCase().split(/\s+/)[0]);
  if (idx === -1) return null;
  let y = Number(period.slice(0, 4));
  let m = Number(period.slice(5, 7)) - 1;
  for (let i = 0; i < 12; i++) {
    m -= 1;
    if (m < 0) {
      m = 11;
      y -= 1;
    }
    if (m === idx) return `${y}-${String(m + 1).padStart(2, "0")}`;
  }
  return null;
}

function tallyOf(goals: GoalRow[], lines: string[]): Tally {
  const t: Tally = { hit: 0, partial: 0, missed: 0, open: 0 };
  for (const g of goals) {
    if (g.status === "hit") t.hit++;
    else if (g.status === "missed") t.missed++;
    else if (g.status === "behind") t.partial++;
    else t.open++;
  }
  for (const line of lines) {
    const s = statusOf(line);
    if (s === "hit") t.hit++;
    else if (s === "missed") t.missed++;
    else if (s === "partial") t.partial++;
  }
  return t;
}

export function hitRate(t: Tally): number | null {
  const marked = t.hit + t.partial + t.missed;
  return marked ? (t.hit + t.partial / 2) / marked : null;
}

export function buildRecord(pastGoals: GoalRow[], history: HistorySection[], reviews: MonthReview[], period: string): MonthRecord[] {
  const byPeriod = new Map<string, MonthRecord>();
  const get = (p: string) => {
    let r = byPeriod.get(p);
    if (!r) {
      r = { period: p, goals: [], weekGoals: [], lines: [], review: null, tally: { hit: 0, partial: 0, missed: 0, open: 0 } };
      byPeriod.set(p, r);
    }
    return r;
  };
  for (const g of pastGoals) {
    if (!g.period) continue;
    const p = g.horizon === "week" ? g.period.slice(0, 7) : g.period;
    (g.horizon === "week" ? get(p).weekGoals : get(p).goals).push(g);
  }
  for (const s of history) {
    const p = periodForMonthName(s.title, period);
    if (p) get(p).lines.push(...s.lines);
  }
  for (const r of reviews) if (r.period < period) get(r.period).review = r;
  const out = [...byPeriod.values()].filter((r) => r.period < period);
  for (const r of out) r.tally = tallyOf([...r.goals, ...r.weekGoals], r.lines);
  return out.sort((a, b) => (a.period < b.period ? 1 : -1));
}

export function gradeTone(g: string | null): "good" | "warn" | "bad" | "none" {
  if (!g) return "none";
  const l = g.trim()[0]?.toUpperCase();
  return l === "A" || l === "B" ? "good" : l === "C" ? "warn" : "bad";
}

// Journal lines carry no track, so guess from the words (as FocusLadder).
export function guessTrack(text: string): Track {
  return /\b(health|sleep|gym|workout|exercise|train|walk|run|yoga|tennis|swim|sugar|carb|diet|fast|weight|kg|bedtime|recovery|hrv|blood|doctor|medic)/i.test(text) ? "health" : "business";
}
