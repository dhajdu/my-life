import 'server-only';
import { airportInfo } from '@/lib/life/extract/airports';
import { arrivalsFrom, coverArrivals, type Covered, type EntryDoc, type EntryLeg } from '@/lib/life/extract/entry-docs';
import { homeAirport } from '@/lib/life/profile';
import { fetchAll } from './data';
import { localDateKey } from './format';
import type { SourceEmail, Trip } from './types';

type Client = Awaited<ReturnType<typeof import('@/lib/life/supabase-server').createLifeClient>>;

export type EntryDocRow = EntryDoc & { source: SourceEmail | null };

type Stop = { country: string | null; iata: string | null } | null;
type LegRow = { trip_id: string | null; kind: string; starts_at: string; start_tz: string; ends_at: string | null; end_tz: string | null; origin: Stop; destination: Stop };

const countryOf = (p: Stop) => p?.country ?? airportInfo(p?.iata)?.country ?? null;
// Far enough back to see the trip that used up a single-entry visa.
const LOOKBACK_MS = 400 * 86_400_000;

// The countries a trip enters, each with the visa, card and pass that cover it.
export async function entryForTrip(supabase: Client, trip: Trip): Promise<Covered[]> {
  const since = new Date(Date.parse(trip.start_on) - LOOKBACK_MS).toISOString();
  const until = new Date(Date.parse(trip.end_on ?? trip.start_on) + 2 * 86_400_000).toISOString();
  const [docs, legs] = await Promise.all([
    fetchAll<EntryDocRow>((from, to) =>
      supabase
        .from('entry_documents')
        .select(
          `id, kind, country, status, reference, document_number, entries, applied_on, issued_on, valid_from, valid_until, arrival_on, document_id, source_item_id,
          source:source_items(id, external_id, received_at, subject:payload->>subject, from:payload->>from, sources(slug))`
        )
        .order('id')
        .range(from, to)
    ),
    fetchAll<LegRow>((from, to) =>
      supabase
        .from('trip_legs')
        .select(
          `trip_id, kind, starts_at, start_tz, ends_at, end_tz,
          origin:places!trip_legs_origin_place_id_fkey(country, iata),
          destination:places!trip_legs_destination_place_id_fkey(country, iata)`
        )
        .neq('status', 'cancelled')
        .gte('starts_at', since)
        .lte('starts_at', until)
        .order('starts_at')
        .order('id')
        .range(from, to)
    ),
  ]);
  const entryLegs: EntryLeg[] = legs.map((l) => ({
    trip_id: l.trip_id,
    kind: l.kind,
    starts_at: l.starts_at,
    ends_at: l.ends_at,
    arrives_on: l.kind !== 'hotel' && l.ends_at ? localDateKey(l.ends_at, l.end_tz ?? l.start_tz) : localDateKey(l.starts_at, l.start_tz),
    from: countryOf(l.origin),
    to: countryOf(l.destination),
  }));
  const home = airportInfo(homeAirport())?.country ?? null;
  return coverArrivals(arrivalsFrom(entryLegs, home), docs).filter((c) => c.trip_id === trip.id);
}
