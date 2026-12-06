// The week around today, for the Today tab: the week's goals and a Monday to
// Sunday strip. The day's journal itself is read and saved by ./journal.ts.
import { supabase } from "@/auth/supabase";
import { addDays } from "@/lib/dates";
import { SLUG } from "@/lib/metrics";
import type { DayFields } from "@shared/journal-fields";

export type WeekGoal = { id: string; title: string; track: "health" | "business"; status: string; focus: boolean };
export type WeekDay = { date: string; journal: boolean; done: number; kcal: number | null };
export type Week = { monday: string; goals: WeekGoal[]; days: WeekDay[] };

// This week's goals (as set on /life/one-thing) and, for each day Monday to
// Sunday: journal written, to-dos ticked, calories logged.
export async function getWeek(monday: string): Promise<Week> {
  const db = supabase();
  const sunday = addDays(monday, 6);
  const [goals, entries, todos, kcal] = await Promise.all([
    db.from("goals").select("id, title, track, status, focus").eq("horizon", "week").eq("period", monday).neq("status", "dropped").order("focus", { ascending: false }).order("created_at"),
    db.from("entries").select("entry_date, fields, body_md").eq("kind", "journal").gte("entry_date", monday).lte("entry_date", sunday),
    db.from("todos").select("done_on").gte("done_on", monday).lte("done_on", sunday),
    db.from("measurements").select("measured_on, value, metrics!inner(slug)").eq("metrics.slug", SLUG.kcalIn).gte("measured_on", monday).lte("measured_on", sunday),
  ]);
  if (goals.error) throw new Error(goals.error.message);
  const written = new Set(
    (entries.data ?? [])
      .filter((e) => {
        const f = e.fields as Partial<DayFields> | null;
        return f ? !!(f.one_thing?.trim() || f.one_thing_health?.trim() || f.gratitude?.some((g) => g.trim())) : !!(e.body_md as string)?.trim();
      })
      .map((e) => e.entry_date as string),
  );
  const kcalBy = new Map((kcal.data ?? []).map((m) => [m.measured_on as string, Number(m.value)]));
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => {
    const date = addDays(monday, i);
    return { date, journal: written.has(date), done: (todos.data ?? []).filter((t) => t.done_on === date).length, kcal: kcalBy.get(date) ?? null };
  });
  return { monday, goals: (goals.data ?? []) as WeekGoal[], days };
}
