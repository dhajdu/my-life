import { StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { supabase } from "@/auth/supabase";
import { C, Card, Err, Loading, Screen, Stat } from "@/ui";
import { allTrips, fetchAll, loadHome } from "@/travel/data";
import { EARTH_KM, isCurrent, isHome, km, localDateKey, nightsOf, todayKey } from "@/travel/format";
import { Empty, TravelTabs, TripRow } from "@/travel/ui";
import { TRAVEL_TAB, useLoad } from "@/travel/views";
import type { Trip } from "@/travel/types";

type LegPlace = { country: string | null; iata: string | null; kind: string; lat: number | null; lng: number | null };
type LegStat = { trip_id: string | null; kind: string; starts_at: string; start_tz: string; origin: LegPlace | null; destination: LegPlace | null };
type Stamp = { country: string; code: string | null; first: string; visits: number };
type Week = { away: number; business: number; current: boolean };

const LEG_PLACE = "country, iata, kind, lat, lng";
const INKS = [C.blue, C.magenta, C.navy, C.mintInk];
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

// Everything the Past tab shows, worked out the way the website's /life/travel/past does.
async function loadPast() {
  const db = supabase();
  const today = todayKey();
  const now = new Date().toISOString();
  const [trips, legs, home] = await Promise.all([
    allTrips(),
    fetchAll<LegStat>((from, to) =>
      db
        .from("trip_legs")
        .select(`trip_id, kind, starts_at, start_tz, origin:places!trip_legs_origin_place_id_fkey(${LEG_PLACE}), destination:places!trip_legs_destination_place_id_fkey(${LEG_PLACE})`)
        .neq("status", "cancelled")
        .lte("starts_at", now)
        .range(from, to)
    ),
    loadHome(),
  ]);

  const started = trips.filter((t) => t.start_on <= today);
  const past = trips.filter((t) => (t.end_on ?? t.start_on) < today);
  const countries = new Set(
    legs
      .map((l) => l.destination)
      .filter((d): d is LegPlace => !!d && !!d.country && !isHome(d, home))
      .map((d) => d.country!.trim().toLowerCase())
  );
  const stats = [
    { label: "Countries", value: countries.size },
    { label: "Trips", value: started.length },
    { label: "Flights", value: legs.filter((l) => l.kind === "flight").length },
    { label: "Nights away", value: started.reduce((n, t) => n + nightsOf(t, today), 0) },
  ];

  const byYear = new Map<string, Trip[]>();
  for (const t of past) {
    const y = t.start_on.slice(0, 4);
    byYear.set(y, [...(byYear.get(y) ?? []), t]);
  }

  const stampMap = new Map<string, Stamp & { trips: Set<string> }>();
  legs.forEach((l, i) => {
    const d = l.destination;
    if (!d?.country || isHome(d, home)) return;
    const key = d.country.trim().toLowerCase();
    const day = localDateKey(l.starts_at, l.start_tz);
    const s = stampMap.get(key) ?? { country: d.country.trim(), code: d.iata, first: day, visits: 0, trips: new Set<string>() };
    if (day < s.first) Object.assign(s, { first: day, code: d.iata ?? s.code });
    s.trips.add(l.trip_id ?? `leg${i}`);
    s.visits = s.trips.size;
    stampMap.set(key, s);
  });
  const stamps = [...stampMap.values()].sort((a, b) => a.first.localeCompare(b.first));

  const flights = legs.filter((l) => l.kind === "flight");
  const flownKm = flights.reduce((n, l) => {
    const a = l.origin;
    const b = l.destination;
    return a?.lat != null && a.lng != null && b?.lat != null && b.lng != null ? n + km({ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }) : n;
  }, 0);
  const firstFlight = flights.reduce<string | null>((m, l) => (!m || l.starts_at < m ? l.starts_at : m), null);
  const since = firstFlight && new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric" }).format(new Date(firstFlight));

  const awayYears = [...new Set(started.map((t) => t.start_on.slice(0, 4)))]
    .sort()
    .reverse()
    .map((year) => ({
      year,
      weeks: Array.from({ length: 53 }, (_, w): Week => {
        let away = 0;
        let business = 0;
        let current = false;
        for (let d = 0; d < 7; d++) {
          const day = new Date(Date.UTC(Number(year), 0, 1 + w * 7 + d)).toISOString().slice(0, 10);
          if (!day.startsWith(year)) continue;
          if (day === today) current = true;
          const t = started.find((t) => day >= t.start_on && day < (t.end_on ?? t.start_on) && day < today);
          if (t) {
            away++;
            if (t.purpose === "business" || t.purpose === "eo") business++;
          }
        }
        return { away, business, current };
      }),
    }));

  return { stats, byYear: [...byYear.entries()], stamps, flownKm, since, awayYears, hasCurrent: trips.some((t) => isCurrent(t, today)) };
}

function stampDate(key: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "2-digit" }).format(new Date(`${key}T00:00:00Z`)).toUpperCase();
}

function weekColor(w: Week): string {
  if (w.away === 0) return C.raised;
  if (w.business > w.away / 2) return C.navy;
  if (w.away > 4) return C.blue;
  if (w.away > 2) return "rgba(61,139,255,0.7)";
  return "rgba(61,139,255,0.35)";
}

export default function TravelPastScreen() {
  const { data, error, refreshing, refresh } = useLoad(loadPast);
  const laps = data ? data.flownKm / EARTH_KM : 0;

  return (
    <Screen title="Travel" sub="Where you have been" refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={TRAVEL_TAB} />
      <TravelTabs active="past" hasCurrent={!!data?.hasCurrent} />
      {error ? <Err msg={error} /> : null}
      {!data ? (
        error ? null : <Loading />
      ) : (
        <View>
          <Card>
            <View style={s.stats}>
              {data.stats.map((st) => (
                <Stat key={st.label} label={st.label} value={st.value.toLocaleString("en-US")} />
              ))}
            </View>
          </Card>

          {data.flownKm > 0 ? (
            <Card>
              <Text style={s.laps}>
                <Text style={{ fontWeight: "900" }}>{laps.toFixed(1)}×</Text> around the Earth
              </Text>
              <View style={s.lapTrack}>
                <View style={[s.lapFill, { width: `${(laps % 1) * 100}%` }]} />
              </View>
              <Text style={s.sub}>
                {Math.round(data.flownKm).toLocaleString("en-US")} km flown{data.since ? ` since ${data.since}` : ""}. The next lap closes in{" "}
                {Math.round((Math.floor(laps) + 1 - laps) * EARTH_KM).toLocaleString("en-US")} km.
              </Text>
            </Card>
          ) : null}

          {data.stamps.length > 0 ? (
            <Card title={`${data.stamps.length} countries`}>
              <View style={s.stamps}>
                {data.stamps.map((st, i) => {
                  const ink = INKS[i % INKS.length];
                  return (
                    <View key={st.country} style={[s.stamp, { borderColor: ink, transform: [{ rotate: `${((i * 37) % 9) - 4}deg` }] }]}>
                      <Text style={[s.stampCode, { color: ink }]}>{st.code ? `${st.code} · ` : ""}ARRIVED</Text>
                      <Text style={[s.stampName, { color: ink }]} numberOfLines={1} adjustsFontSizeToFit>
                        {st.country}
                      </Text>
                      <Text style={[s.stampCode, { color: ink }]}>{stampDate(st.first)}</Text>
                      <Text style={[s.stampCode, { color: ink }]}>
                        {st.visits} {st.visits === 1 ? "visit" : "visits"}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </Card>
          ) : null}

          {data.awayYears.length > 0 ? (
            <Card title="Nights away by week">
              <View style={s.awayRow}>
                <Text style={s.awayYear} />
                <View style={s.months}>
                  {MONTHS.map((m, i) => (
                    <Text key={i} style={s.month}>
                      {m}
                    </Text>
                  ))}
                </View>
              </View>
              {data.awayYears.map((y) => (
                <View key={y.year} style={s.awayRow}>
                  <Text style={s.awayYear}>{y.year}</Text>
                  <View style={s.weeks}>
                    {y.weeks.map((w, i) => (
                      <View key={i} style={[s.week, { backgroundColor: weekColor(w) }, w.current && { borderWidth: 1, borderColor: C.magenta }]} />
                    ))}
                  </View>
                </View>
              ))}
              <View style={s.legend}>
                {[
                  ["rgba(61,139,255,0.35)", "A night or two"],
                  [C.blue, "Most of the week"],
                  [C.navy, "Mostly business or EO"],
                ].map(([c, l]) => (
                  <View key={l} style={s.legendItem}>
                    <View style={[s.week, { backgroundColor: c, flex: 0, width: 8 }]} />
                    <Text style={s.sub}>{l}</Text>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}

          {data.byYear.length === 0 ? (
            <Empty>Trips arrive from Gmail. No past trips yet.</Empty>
          ) : (
            data.byYear.map(([year, list]) => (
              <Card key={year} title={`${year} · ${list.length} ${list.length === 1 ? "trip" : "trips"}`}>
                {list.map((trip) => (
                  <TripRow key={trip.id} trip={trip} />
                ))}
              </Card>
            ))
          )}
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  stats: { flexDirection: "row" },
  laps: { color: C.navy, fontSize: 18 },
  lapTrack: { height: 8, borderRadius: 4, backgroundColor: C.raised, overflow: "hidden", marginVertical: 8 },
  lapFill: { height: "100%", backgroundColor: C.blue },
  sub: { color: C.muted, fontSize: 12 },
  stamps: { flexDirection: "row", flexWrap: "wrap", gap: 10, paddingVertical: 6 },
  stamp: { width: "30%", borderWidth: 2, borderRadius: 10, borderStyle: "dashed", padding: 6, alignItems: "center" },
  stampCode: { fontSize: 9, fontWeight: "800", letterSpacing: 0.5 },
  stampName: { fontSize: 14, fontWeight: "900", marginVertical: 2 },
  awayRow: { flexDirection: "row", alignItems: "center", gap: 6, marginVertical: 2 },
  awayYear: { width: 34, color: C.muted, fontSize: 11, fontWeight: "700" },
  months: { flex: 1, flexDirection: "row", justifyContent: "space-between" },
  month: { color: C.muted, fontSize: 9 },
  weeks: { flex: 1, flexDirection: "row", gap: 1 },
  week: { flex: 1, height: 12, borderRadius: 2 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
});
