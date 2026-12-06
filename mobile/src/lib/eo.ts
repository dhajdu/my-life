// The EO forum, against the same rows as /life/eo: entries of kind eo_update
// and presentation, with the month review (reviews, review_scores, areas)
// that carries an update's scores. A section edit is the web's saveEoSection:
// the same splice (shared/eo), refused if the text changed since it loaded.
import { supabase } from "@/auth/supabase";
import { replaceEoSection } from "@shared/eo";

export { EO_LABEL, EO_ORDER, eoLine, splitEo, type EoLine, type EoSection } from "@shared/eo";

export type EoEntry = { id: string; entry_date: string; title: string | null; body_md: string };
export type EoListRow = { id: string; entry_date: string; title: string | null; one_word: string | null; scores: Record<string, number> | null };

const check = <T,>(r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data;
};

async function areaSlugs(): Promise<Map<string, string>> {
  const rows = (check(await supabase().from("areas").select("id, slug")) ?? []) as { id: string; slug: string }[];
  return new Map(rows.map((a) => [a.id, a.slug]));
}

export async function loadUpdates(): Promise<EoListRow[]> {
  const db = supabase();
  const [updates, slugOf] = await Promise.all([
    db.from("entries").select("id, entry_date, title").eq("kind", "eo_update").order("entry_date", { ascending: false }),
    areaSlugs(),
  ]);
  const rows = (check(updates) ?? []) as { id: string; entry_date: string; title: string | null }[];
  const ids = rows.map((u) => u.id);
  const reviews = ids.length ? ((check(await db.from("reviews").select("id, entry_id, one_word").in("entry_id", ids)) ?? []) as { id: string; entry_id: string; one_word: string | null }[]) : [];
  const scores = reviews.length
    ? ((check(await db.from("review_scores").select("review_id, area_id, score").in("review_id", reviews.map((r) => r.id))) ?? []) as { review_id: string; area_id: string; score: number | string | null }[])
    : [];
  const byReview = new Map<string, Record<string, number>>();
  for (const s of scores) {
    const slug = slugOf.get(s.area_id);
    if (s.score === null || !slug) continue;
    byReview.set(s.review_id, { ...(byReview.get(s.review_id) ?? {}), [slug]: Number(s.score) });
  }
  const byEntry = new Map(reviews.map((r) => [r.entry_id, r]));
  return rows.map((u) => {
    const r = byEntry.get(u.id);
    return { ...u, one_word: r?.one_word ?? null, scores: r ? byReview.get(r.id) ?? null : null };
  });
}

export type EoUpdate = { entry: EoEntry; review: { period: string; one_word: string | null } | null; scores: Record<string, number>; presentations: EoEntry[] };

export async function loadUpdate(id: string): Promise<EoUpdate | null> {
  const db = supabase();
  const entry = check(await db.from("entries").select("id, entry_date, title, body_md").eq("kind", "eo_update").eq("id", id).maybeSingle()) as EoEntry | null;
  if (!entry) return null;
  const [slugOf, review, pres] = await Promise.all([
    areaSlugs(),
    db.from("reviews").select("id, period, one_word").eq("entry_id", entry.id).maybeSingle(),
    db.from("entries").select("id, entry_date, title, body_md").eq("kind", "presentation").eq("entry_date", entry.entry_date).order("title"),
  ]);
  const r = check(review) as { id: string; period: string; one_word: string | null } | null;
  const rows = r ? ((check(await db.from("review_scores").select("area_id, score").eq("review_id", r.id)) ?? []) as { area_id: string; score: number | string | null }[]) : [];
  const scores: Record<string, number> = {};
  for (const s of rows) {
    const slug = slugOf.get(s.area_id);
    if (slug && s.score !== null) scores[slug] = Number(s.score);
  }
  const presentations = ((check(pres) ?? []) as EoEntry[]).filter((p) => p.body_md.trim().length > 0);
  return { entry, review: r ? { period: r.period, one_word: r.one_word } : null, scores, presentations };
}

// Each presentation once, at its latest version, with the dates it was carried.
export async function loadPresentations(): Promise<{ latest: EoEntry; dates: string[] }[]> {
  const rows = ((check(await supabase().from("entries").select("id, entry_date, title, body_md").eq("kind", "presentation").order("entry_date", { ascending: false })) ?? []) as EoEntry[]).filter(
    (p) => p.body_md.trim().length > 0
  );
  const byTitle = new Map<string, { latest: EoEntry; dates: string[] }>();
  for (const p of rows) {
    const key = (p.title ?? "").trim().toLowerCase();
    const cur = byTitle.get(key);
    if (cur) cur.dates.push(p.entry_date);
    else byTitle.set(key, { latest: p, dates: [p.entry_date] });
  }
  return [...byTitle.values()].sort((a, b) => b.latest.entry_date.localeCompare(a.latest.entry_date));
}

// Rewrites one section (raw lines start..end) of an update or presentation.
export async function saveEoSection(id: string, start: number, end: number, prev: string, text: string): Promise<void> {
  const db = supabase();
  const entry = check(await db.from("entries").select("id, body_md").eq("id", id).in("kind", ["eo_update", "presentation"]).maybeSingle()) as { id: string; body_md: string } | null;
  if (!entry) throw new Error("Update not found");
  const body = replaceEoSection(entry.body_md, start, end, prev, text);
  check(await db.from("entries").update({ body_md: body }).eq("id", id));
}
