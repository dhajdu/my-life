// Travel data, read and written the way the website does
// (src/components/life/travel/data.ts and src/app/life/(app)/travel/[id]/actions.ts):
// direct Supabase under the owner's RLS.
import { supabase } from "@/auth/supabase";
import { isCurrent, phoneTz } from "./format";
import type { Home, Leg, Place, Purpose, Trip } from "./types";

const PLACE = "id, name, city, country, lat, lng, kind, iata";

export const TRIP_SELECT =
  "id, title, title_locked, start_on, end_on, purpose, notes, primary_place_id, primary:places!trips_primary_place_id_fkey(name, city, country, lat, lng)";

const LEG_SELECT = `id, trip_id, kind, status, confirmation_code, provider, number, starts_at, start_tz, ends_at, end_tz, address,
  origin:places!trip_legs_origin_place_id_fkey(${PLACE}),
  destination:places!trip_legs_destination_place_id_fkey(${PLACE}),
  source:source_items(id, external_id, received_at, subject:payload->>subject, from:payload->>from, sources(slug))`;

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

// PostgREST caps responses at 1000 rows, so page through everything.
export async function fetchAll<T>(build: (from: number, to: number) => Page): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; ; from += size) {
    const { data, error } = await build(from, from + size - 1);
    if (error) throw new Error(error.message);
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < size) return out;
  }
}

let homeCache: Home | null = null;

// Home is the airport flown out of most, at the phone's time zone.
export async function loadHome(): Promise<Home> {
  if (homeCache) return homeCache;
  const db = supabase();
  const rows = await fetchAll<{ origin: Pick<Place, "iata" | "lat" | "lng"> | null }>((from, to) =>
    db.from("trip_legs").select("origin:places!trip_legs_origin_place_id_fkey(iata, lat, lng)").eq("kind", "flight").neq("status", "cancelled").range(from, to)
  );
  const counts = new Map<string, { n: number; lat: number | null; lng: number | null }>();
  for (const r of rows) {
    const o = r.origin;
    if (!o?.iata) continue;
    const c = counts.get(o.iata) ?? { n: 0, lat: o.lat, lng: o.lng };
    c.n += 1;
    counts.set(o.iata, c);
  }
  const top = [...counts.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  homeCache = { iata: top?.[0] ?? null, lat: top?.[1].lat ?? null, lng: top?.[1].lng ?? null, tz: phoneTz() };
  return homeCache;
}

export async function legsForTrips(tripIds: string[]): Promise<Leg[]> {
  if (tripIds.length === 0) return [];
  const db = supabase();
  return fetchAll<Leg>((from, to) => db.from("trip_legs").select(LEG_SELECT).in("trip_id", tripIds).order("starts_at").range(from, to));
}

export async function allTrips(): Promise<Trip[]> {
  const db = supabase();
  return fetchAll<Trip>((from, to) => db.from("trips").select(TRIP_SELECT).order("start_on", { ascending: false }).range(from, to));
}

// Every trip underway or ahead, and their live legs. `current` is the trip
// underway today (the latest to start, should two overlap).
export async function loadLiveTravel(today: string): Promise<{ current: Trip | null; upcoming: Trip[]; legs: Leg[] }> {
  const db = supabase();
  const live = `end_on.gte.${today},and(end_on.is.null,start_on.gte.${today})`;
  const [tripsRes, legsRes] = await Promise.all([
    db.from("trips").select(TRIP_SELECT).or(live).order("start_on"),
    db
      .from("trip_legs")
      .select(`${LEG_SELECT}, trips!inner(start_on, end_on)`)
      .or(live, { referencedTable: "trips" })
      .neq("status", "cancelled")
      .order("starts_at"),
  ]);
  if (tripsRes.error) throw new Error(tripsRes.error.message);
  if (legsRes.error) throw new Error(legsRes.error.message);
  const trips = (tripsRes.data ?? []) as unknown as Trip[];
  const underway = trips.filter((t) => isCurrent(t, today));
  return {
    current: underway[underway.length - 1] ?? null,
    upcoming: trips.filter((t) => t.start_on > today),
    legs: (legsRes.data ?? []) as unknown as Leg[],
  };
}

export type Entry = { id: string; entry_date: string; title: string | null; kind: string; body_md: string };

// One trip with its bookings and what was written during it.
export async function loadTrip(id: string): Promise<{ trip: Trip; legs: Leg[]; written: Entry[] } | null> {
  const db = supabase();
  const { data: row, error } = await db.from("trips").select(TRIP_SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) return null;
  const trip = row as unknown as Trip;
  const lastDay = trip.end_on ?? trip.start_on;
  const [legs, linkRes, rangeRes] = await Promise.all([
    legsForTrips([trip.id]),
    db.from("links").select("to_id").eq("from_type", "trips").eq("from_id", trip.id).eq("relation", "during").eq("to_type", "entries"),
    db
      .from("entries")
      .select("id, entry_date, title, kind, body_md")
      .gte("entry_date", trip.start_on)
      .lte("entry_date", lastDay)
      .neq("kind", "reference")
      .order("entry_date"),
  ]);
  if (linkRes.error) throw new Error(linkRes.error.message);
  if (rangeRes.error) throw new Error(rangeRes.error.message);
  const entries = new Map<string, Entry>(((rangeRes.data ?? []) as Entry[]).map((e) => [e.id, e]));
  const linkedIds = ((linkRes.data ?? []) as { to_id: string }[]).map((l) => l.to_id).filter((x) => !entries.has(x));
  if (linkedIds.length > 0) {
    const { data, error: e } = await db.from("entries").select("id, entry_date, title, kind, body_md").in("id", linkedIds);
    if (e) throw new Error(e.message);
    for (const r of (data ?? []) as Entry[]) entries.set(r.id, r);
  }
  const written = [...entries.values()].sort((a, b) => a.entry_date.localeCompare(b.entry_date));
  return { trip, legs, written };
}

async function updateTrip(id: string, patch: Record<string, unknown>) {
  const { error } = await supabase().from("trips").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
}

// Renaming locks the title so the trip builder stops regenerating it.
export async function updateTripTitle(id: string, title: string) {
  const t = title.trim().slice(0, 200);
  if (!t) return;
  await updateTrip(id, { title: t, title_locked: true });
}

export async function updateTripPurpose(id: string, purpose: Purpose) {
  await updateTrip(id, { purpose });
}

export async function updateTripNotes(id: string, notes: string) {
  const n = notes.trim().slice(0, 20_000);
  await updateTrip(id, { notes: n || null });
}

// Deleting a trip cancels its bookings too; otherwise the next trip rebuild
// would group the same legs into the trip again.
export async function deleteTrip(id: string) {
  const db = supabase();
  const legs = await db.from("trip_legs").update({ status: "cancelled", trip_id: null }).eq("trip_id", id);
  if (legs.error) throw new Error(legs.error.message);
  const links = await db.from("links").delete().eq("from_type", "trips").eq("from_id", id);
  if (links.error) throw new Error(links.error.message);
  const trip = await db.from("trips").delete().eq("id", id);
  if (trip.error) throw new Error(trip.error.message);
}
