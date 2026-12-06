// The journal day and its to-do list, against the same rows as /life/journal/[date]
// (src/lib/life/journal.ts and its server actions): entries (kind journal),
// todos and the weight measurement. The fields, their markdown and the day's
// title come from the website's own shared module, so both write one format.
import { supabase } from "@/auth/supabase";
import { dayFields, dayTitle, EMPTY_FIELDS, parseRoutine, renderDay, type DayFields, type RoutineStep } from "@shared/journal-fields";
import { fieldsFromMarkdown, parseRoutineDay } from "@shared/focus-parse";
import { addDays } from "./dates";

export { dayFields, EMPTY_FIELDS, isDateKey, type DayFields, type RoutineStep } from "@shared/journal-fields";

export type JournalEntry = { id: string; entry_date: string; title: string | null; body_md: string; fields: DayFields | null };
export type Todo = { id: string; parent_id: string | null; title: string; added_on: string; done_on: string | null; dropped_on: string | null; planned_on: string | null; sort_order: number };
export type TodoNode = Todo & { children: Todo[] };

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const check = <T,>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

// The day's entry: the one written in the app if there is one, else the Notion one.
export async function getEntry(date: string): Promise<JournalEntry | null> {
  const rows = check(await supabase().from("entries").select("id, entry_date, title, body_md, fields").eq("kind", "journal").eq("entry_date", date).order("created_at", { ascending: false })) as JournalEntry[] | null;
  return rows?.find((r) => r.fields) ?? rows?.[0] ?? null;
}

// The form's starting values: the app's fields, else parsed from the synced text.
export const entryFields = (e: JournalEntry | null): DayFields => dayFields(e?.fields ?? (e ? fieldsFromMarkdown(e.body_md) : EMPTY_FIELDS));

// Day N of the routine: the latest titled day on or before `date`, carried forward.
export async function getDayNumber(date: string): Promise<number | null> {
  const { data } = await supabase().from("entries").select("entry_date, title").eq("kind", "journal").lte("entry_date", date).ilike("title", "Day %").order("entry_date", { ascending: false }).limit(1);
  const row = data?.[0] as { entry_date: string; title: string } | undefined;
  const n = row ? parseRoutineDay(row.title) : null;
  return n === null || !row ? null : n + daysBetween(row.entry_date, date);
}

// Writes the day's fields: updates the app-written entry if there is one, else creates it.
export async function saveDay(date: string, fields: DayFields): Promise<void> {
  const db = supabase();
  const clean: DayFields = {
    one_thing: fields.one_thing.trim().slice(0, 300),
    one_thing_health: fields.one_thing_health.trim().slice(0, 300),
    gratitude: [0, 1, 2].map((i) => (fields.gratitude[i] ?? "").trim().slice(0, 500)),
    nhb: fields.nhb.trim().slice(0, 20000),
  };
  const row = { title: dayTitle(await getDayNumber(date), clean), body_md: renderDay(clean), fields: clean };
  const existing = check(await db.from("entries").select("id").eq("kind", "journal").eq("entry_date", date).not("fields", "is", null).limit(1));
  if (existing?.length) {
    check(await db.from("entries").update(row).eq("id", existing[0].id));
  } else {
    const { data: area } = await db.from("areas").select("id").eq("slug", "mind").single();
    check(await db.from("entries").insert({ kind: "journal", entry_date: date, area_id: area?.id ?? null, ...row }));
  }
}

// What was open on `date` (added by then, not yet done or dropped) and what got done that day.
export async function getTodos(date: string): Promise<{ open: TodoNode[]; done: TodoNode[] }> {
  const rows = (check(
    await supabase()
      .from("todos")
      .select("id, parent_id, title, added_on, done_on, dropped_on, planned_on, sort_order")
      .lte("added_on", date)
      .or(`done_on.is.null,done_on.gte.${date}`)
      .or(`dropped_on.is.null,dropped_on.gt.${date}`)
      .order("sort_order")
      .order("created_at"),
  ) ?? []) as Todo[];
  const openOn = (t: Todo) => (t.done_on === null || t.done_on > date) && (t.dropped_on === null || t.dropped_on > date);
  const doneOn = (t: Todo) => t.done_on === date;
  const byParent = new Map<string | null, Todo[]>();
  for (const t of rows) byParent.set(t.parent_id, [...(byParent.get(t.parent_id) ?? []), t]);
  const roots = rows.filter((t) => t.parent_id === null || !rows.some((p) => p.id === t.parent_id));
  const nodes: TodoNode[] = roots.map((t) => ({ ...t, children: byParent.get(t.id) ?? [] }));
  return {
    open: nodes.filter((n) => openOn(n) || n.children.some(openOn)).map((n) => ({ ...n, children: n.children.filter(openOn) })),
    done: nodes.filter((n) => doneOn(n) || n.children.some(doneOn)).map((n) => ({ ...n, children: n.children.filter(doneOn) })),
  };
}

// Items and sub-items ticked off on `date`.
export const doneCount = (done: TodoNode[], date: string) => done.reduce((n, d) => n + (d.done_on === date ? 1 : 0) + d.children.length, 0);

// A new item goes into `date`, at the end of that day's list; a sub-item under its parent.
export async function addTodo(date: string, title: string, parentId: string | null = null): Promise<string | null> {
  const t = title.trim().slice(0, 300);
  if (!t) return null;
  const db = supabase();
  let planned: { planned_on: string; sort_order: number } | null = null;
  if (!parentId) {
    const { data: lastRow } = await db.from("todos").select("sort_order").order("sort_order", { ascending: false }).limit(1);
    planned = { planned_on: date, sort_order: (lastRow?.[0]?.sort_order ?? 0) + 1 };
  }
  const row = check(await db.from("todos").insert({ title: t, parent_id: parentId, added_on: date, ...planned }).select("id").single()) as { id: string } | null;
  return row?.id ?? null;
}

export async function setTodoDone(id: string, date: string, done: boolean): Promise<void> {
  check(await supabase().from("todos").update({ done_on: done ? date : null }).eq("id", id));
}

export async function renameTodo(id: string, title: string): Promise<void> {
  const t = title.trim().slice(0, 300);
  if (t) check(await supabase().from("todos").update({ title: t }).eq("id", id));
}

export async function dropTodo(id: string, date: string): Promise<void> {
  check(await supabase().from("todos").update({ dropped_on: date }).eq("id", id));
}

// Takes back a drop (the Undo after dropping).
export async function undropTodo(id: string): Promise<void> {
  check(await supabase().from("todos").update({ dropped_on: null }).eq("id", id));
}

// Above the line (planned for `date`) or another day (null), as dragging across the line does on the web.
export async function planTodo(id: string, plannedOn: string | null): Promise<void> {
  check(await supabase().from("todos").update({ planned_on: plannedOn }).eq("id", id));
}

// Things finished on each day of the month holding `date`.
export async function doneByDay(date: string): Promise<Map<string, number>> {
  const month = date.slice(0, 7);
  const end = addDays(`${month}-01`, 40).slice(0, 7);
  const rows = (check(await supabase().from("todos").select("done_on").gte("done_on", `${month}-01`).lt("done_on", `${end}-01`)) ?? []) as { done_on: string }[];
  const out = new Map<string, number>();
  for (const r of rows) out.set(r.done_on, (out.get(r.done_on) ?? 0) + 1);
  return out;
}

// This week's commitments (Monday start), by track, from goals.
export type WeekGoal = { id: string; title: string; track: string | null; status: string };
export const weekStart = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
export async function getWeekGoals(date: string): Promise<WeekGoal[]> {
  const rows = check(await supabase().from("goals").select("id, title, track, status").eq("horizon", "week").eq("period", weekStart(date)).neq("status", "dropped").order("focus", { ascending: false }).order("created_at"));
  return (rows ?? []) as WeekGoal[];
}

// The daily routine reference block (latest "Daily routine…" reference entry), as time and activity.
export async function getRoutine(): Promise<RoutineStep[]> {
  const { data } = await supabase().from("entries").select("body_md").eq("kind", "reference").ilike("title", "daily routine%").order("entry_date", { ascending: false }).limit(1);
  const md = (data?.[0] as { body_md: string } | undefined)?.body_md ?? "";
  return parseRoutine(md.split("\n"));
}
