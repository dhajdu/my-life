// The timeline, as /life/timeline: records, trips and journal / EO entries
// merged newest first, filtered by area, a decade or year window and a search.
// The same three queries as the web page, under RLS.
import { supabase } from "@/auth/supabase";
import { formatDate } from "@shared/format";
import { TIMELINE_KIND_LABEL, TIMELINE_PAGE, timelineWindow, type TimelineZoom } from "@shared/records";
import type { AreaRow } from "./areas";

export type TimelineItem = { key: string; date: string; end?: string | null; areaId: string | null; kind: string; title: string; tripId?: string };
export type TimelineQuery = { area: AreaRow | null; areas: AreaRow[]; zoom: TimelineZoom; at?: string; q?: string; page: number };

export async function getTimeline({ area, areas, zoom, at, q, page }: TimelineQuery): Promise<{ items: TimelineItem[]; hasMore: boolean }> {
  const db = supabase();
  const { from, to } = timelineWindow(zoom, at);
  const limit = page * TIMELINE_PAGE + 1;

  let recordsQ = db.from("records").select("id, area_id, kind, title, started_on, ended_on").not("started_on", "is", null);
  if (area) recordsQ = recordsQ.eq("area_id", area.id);
  if (from) recordsQ = recordsQ.gte("started_on", from);
  if (to) recordsQ = recordsQ.lte("started_on", to);
  if (q) recordsQ = recordsQ.ilike("title", `%${q}%`);

  const includeTrips = !area || area.slug === "places";
  let tripsQ = db.from("trips").select("id, title, start_on, end_on");
  if (from) tripsQ = tripsQ.gte("start_on", from);
  if (to) tripsQ = tripsQ.lte("start_on", to);
  if (q) tripsQ = tripsQ.ilike("title", `%${q}%`);

  let entriesQ = db.from("entries").select("id, area_id, kind, entry_date, title");
  entriesQ = q ? entriesQ.neq("kind", "reference").textSearch("search", q, { type: "websearch", config: "english" }) : entriesQ.in("kind", ["journal", "eo_update"]);
  if (area) entriesQ = entriesQ.eq("area_id", area.id);
  if (from) entriesQ = entriesQ.gte("entry_date", from);
  if (to) entriesQ = entriesQ.lte("entry_date", to);

  const [recordsRes, tripsRes, entriesRes] = await Promise.all([
    recordsQ.order("started_on", { ascending: false }).limit(limit),
    includeTrips ? tripsQ.order("start_on", { ascending: false }).limit(limit) : Promise.resolve({ data: [], error: null }),
    entriesQ.order("entry_date", { ascending: false }).limit(limit),
  ]);
  const error = recordsRes.error ?? tripsRes.error ?? entriesRes.error;
  if (error) throw new Error(error.message);

  const placesId = areas.find((a) => a.slug === "places")?.id ?? null;
  const items: TimelineItem[] = [
    ...((recordsRes.data ?? []) as { id: string; area_id: string; kind: string; title: string; started_on: string; ended_on: string | null }[]).map((r) => ({
      key: `r-${r.id}`,
      date: r.started_on,
      end: r.ended_on,
      areaId: r.area_id,
      kind: r.kind,
      title: r.title,
    })),
    ...((tripsRes.data ?? []) as { id: string; title: string; start_on: string; end_on: string | null }[]).map((t) => ({
      key: `t-${t.id}`,
      date: t.start_on,
      end: t.end_on,
      areaId: placesId,
      kind: "trip",
      title: t.title,
      tripId: t.id,
    })),
    ...((entriesRes.data ?? []) as { id: string; area_id: string | null; kind: string; entry_date: string; title: string | null }[]).map((e) => ({
      key: `e-${e.id}`,
      date: e.entry_date,
      areaId: e.area_id,
      kind: e.kind,
      title: e.title || `${TIMELINE_KIND_LABEL[e.kind] ?? e.kind}, ${formatDate(e.entry_date)}`,
    })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));

  return { items: items.slice((page - 1) * TIMELINE_PAGE, page * TIMELINE_PAGE), hasMore: items.length > page * TIMELINE_PAGE };
}
