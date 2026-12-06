import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import MapView, { Circle, Marker, Polyline } from "react-native-maps";
import { supabase } from "@/auth/supabase";
import { C, Card, Err, Loading, Screen } from "@/ui";
import { fetchAll, loadHome } from "@/travel/data";
import { isCurrent, isHome, km, todayKey, type LatLng } from "@/travel/format";
import { Empty, TravelTabs } from "@/travel/ui";
import { TRAVEL_HEADER, useLoad } from "@/travel/views";
import type { Place } from "@/travel/types";

type Ref = { trip_id: string | null; kind: string; starts_at: string; origin_place_id: string | null; destination_place_id: string | null };
type TripRef = { id: string; primary_place_id: string | null; start_on: string; end_on: string | null; purpose: string };
type Pin = { id: string; label: string; code: string; lat: number; lng: number; byYear: Record<string, number>; home: boolean };
type Arc = { key: string; from: LatLng; to: LatLng; year: string; business: boolean; eo: boolean; count: number; trips: string[] };

const ALL = "All";

// Places visited and routes flown, worked out the way the website's /life/travel/map does.
async function loadMap() {
  const db = supabase();
  const [places, legs, trips, home] = await Promise.all([
    fetchAll<Place>((from, to) => db.from("places").select("id, name, city, country, lat, lng, kind, iata").range(from, to)),
    fetchAll<Ref>((from, to) => db.from("trip_legs").select("trip_id, kind, starts_at, origin_place_id, destination_place_id").neq("status", "cancelled").range(from, to)),
    fetchAll<TripRef>((from, to) => db.from("trips").select("id, primary_place_id, start_on, end_on, purpose").range(from, to)),
    loadHome(),
  ]);

  // Visits = distinct trips that touched the place (legs without a trip count once each), per year.
  const visits = new Map<string, Map<string, Set<string>>>();
  const touch = (placeId: string | null, key: string, year: string) => {
    if (!placeId) return;
    const byYear = visits.get(placeId) ?? new Map<string, Set<string>>();
    visits.set(placeId, byYear);
    byYear.set(year, (byYear.get(year) ?? new Set()).add(key));
  };
  legs.forEach((l, i) => {
    const key = l.trip_id ?? `leg${i}`;
    touch(l.origin_place_id, key, l.starts_at.slice(0, 4));
    touch(l.destination_place_id, key, l.starts_at.slice(0, 4));
  });
  trips.forEach((t) => touch(t.primary_place_id, t.id, t.start_on.slice(0, 4)));
  const total = (id: string) => new Set([...visits.get(id)!.values()].flatMap((st) => [...st])).size;

  const visited = places
    .filter((p) => visits.has(p.id))
    .map((p) => ({ place: p, count: total(p.id) }))
    .sort((a, b) => b.count - a.count || a.place.name.localeCompare(b.place.name));
  const pins: Pin[] = visited
    .filter((v) => v.place.lat != null && v.place.lng != null)
    .map(({ place }) => ({
      id: place.id,
      label: place.iata ? `${place.name} (${place.iata})` : place.name,
      code: place.iata ?? place.city ?? place.name,
      lat: place.lat!,
      lng: place.lng!,
      byYear: Object.fromEntries([...visits.get(place.id)!].map(([y, st]) => [y, st.size])),
      home: isHome(place, home),
    }));

  const byId = new Map(places.map((p) => [p.id, p]));
  const business = new Set(trips.filter((t) => t.purpose === "business").map((t) => t.id));
  const eo = new Set(trips.filter((t) => t.purpose === "eo").map((t) => t.id));
  const arcMap = new Map<string, Arc>();
  legs.forEach((l, i) => {
    const a = l.origin_place_id ? byId.get(l.origin_place_id) : undefined;
    const b = l.destination_place_id ? byId.get(l.destination_place_id) : undefined;
    if (!a || !b || a.id === b.id || a.lat == null || a.lng == null || b.lat == null || b.lng == null) return;
    const year = l.starts_at.slice(0, 4);
    const key = `${year}:${a.id}:${b.id}`;
    const arc = arcMap.get(key) ?? {
      key,
      from: { lat: a.lat, lng: a.lng },
      to: { lat: b.lat, lng: b.lng },
      year,
      business: !!l.trip_id && business.has(l.trip_id),
      eo: !!l.trip_id && eo.has(l.trip_id),
      count: 0,
      trips: [],
    };
    arc.count += 1;
    arc.trips.push(l.trip_id ?? `leg${i}`);
    arcMap.set(key, arc);
  });
  const arcs = [...arcMap.values()].sort((x, y) => x.key.localeCompare(y.key));
  const today = todayKey();
  return { visited, pins, arcs, home, hasCurrent: trips.some((t) => isCurrent(t, today)) };
}

const arcColor = (a: Arc) => (a.business ? C.navy : a.eo ? C.magenta : C.blue);

export default function TravelMapScreen() {
  const { data, error, refreshing, refresh } = useLoad(loadMap);
  const [year, setYear] = useState(ALL);

  const years = useMemo(() => (data ? [...new Set(data.arcs.map((a) => a.year))].sort() : []), [data]);
  const shown = data ? data.arcs.filter((a) => year === ALL || a.year === year) : [];
  const counted = data
    ? data.pins
        .map((p) => ({ ...p, count: year === ALL ? Object.values(p.byYear).reduce((n, c) => n + c, 0) : (p.byYear[year] ?? 0) }))
        .filter((p) => p.home || p.count > 0)
    : [];
  const max = Math.max(1, ...counted.map((p) => p.count));
  const trips = new Set(shown.flatMap((a) => a.trips)).size;
  const distance = shown.reduce((n, a) => n + km(a.from, a.to) * a.count, 0);
  const places = counted.filter((p) => !p.home).length;
  const center = data?.home.lat != null && data.home.lng != null ? { latitude: data.home.lat, longitude: data.home.lng } : { latitude: 15, longitude: 110 };

  return (
    <Screen title="Travel" sub="Everywhere you have been" refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={TRAVEL_HEADER} />
      <TravelTabs active="map" hasCurrent={!!data?.hasCurrent} />
      {error ? <Err msg={error} /> : null}
      {!data ? (
        error ? null : <Loading />
      ) : data.visited.length === 0 ? (
        <Empty>Places come from the airports and hotels on your bookings, which arrive from Gmail. None yet.</Empty>
      ) : (
        <View>
          <Text style={s.stat}>
            <Text style={s.b}>{trips}</Text> trips · <Text style={s.b}>{places}</Text> places · <Text style={s.b}>{Math.round(distance).toLocaleString("en-US")}</Text> km
          </Text>
          {years.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.seg}>
              {[ALL, ...years].map((y) => (
                <Pressable key={y} onPress={() => setYear(y)} style={[s.segBtn, y === year && s.segOn]}>
                  <Text style={[s.segText, y === year && { color: "#fff" }]}>{y}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}

          {data.pins.length > 0 ? (
            <View style={s.mapWrap}>
              <MapView style={s.map} initialRegion={{ ...center, latitudeDelta: 70, longitudeDelta: 90 }} rotateEnabled={false} pitchEnabled={false}>
                {shown.map((a) => (
                  <Polyline
                    key={a.key}
                    geodesic
                    coordinates={[
                      { latitude: a.from.lat, longitude: a.from.lng },
                      { latitude: a.to.lat, longitude: a.to.lng },
                    ]}
                    strokeColor={arcColor(a)}
                    strokeWidth={1.5 + Math.min(a.count - 1, 4) * 0.5}
                  />
                ))}
                {counted.map((p) =>
                  p.home ? (
                    <Marker key={p.id} coordinate={{ latitude: p.lat, longitude: p.lng }} title={`${p.label} · home`} pinColor={C.magenta} />
                  ) : (
                    <Circle
                      key={p.id}
                      center={{ latitude: p.lat, longitude: p.lng }}
                      radius={30_000 + 120_000 * Math.sqrt(p.count / max)}
                      fillColor="rgba(40,123,232,0.55)"
                      strokeColor={C.blue}
                      strokeWidth={1}
                    />
                  )
                )}
              </MapView>
            </View>
          ) : (
            <Empty>{data.visited.length} places visited, but none has coordinates yet, so there is nothing to pin.</Empty>
          )}
          <View style={s.legend}>
            {[
              [C.magenta, "Home"],
              [C.blue, "Personal or holiday"],
              [C.navy, "Business"],
              [C.magenta, "EO"],
            ].map(([c, l]) => (
              <View key={l} style={s.legendItem}>
                <View style={[s.dot, { backgroundColor: c }]} />
                <Text style={s.small}>{l}</Text>
              </View>
            ))}
            <Text style={s.small}>Bigger circle means more trips</Text>
          </View>
          {data.pins.length < data.visited.length ? (
            <Text style={s.small}>{data.visited.length - data.pins.length} places without coordinates are listed below but not pinned</Text>
          ) : null}

          <Card title={`${data.visited.length} places`} style={{ marginTop: 12 }}>
            {data.visited.map(({ place, count }) => (
              <View key={place.id} style={s.place}>
                <View style={[s.dot, { backgroundColor: isHome(place, data.home) ? C.magenta : place.lat != null ? C.blue : C.line }]} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={s.placeName} numberOfLines={1}>
                    {place.name}
                    {place.iata && place.iata !== place.name ? <Text style={s.small}> · {place.iata}</Text> : null}
                  </Text>
                  {place.city || place.country ? (
                    <Text style={s.small} numberOfLines={1}>
                      {[place.city, place.country].filter(Boolean).join(", ")}
                    </Text>
                  ) : null}
                </View>
                <Text style={s.small}>
                  {count} {count === 1 ? "trip" : "trips"}
                </Text>
              </View>
            ))}
          </Card>
        </View>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  stat: { color: C.text, fontSize: 14, marginBottom: 8 },
  b: { fontWeight: "800", color: C.navy },
  seg: { gap: 6, paddingBottom: 10 },
  segBtn: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: "#fff" },
  segOn: { backgroundColor: C.blue, borderColor: C.blue },
  segText: { color: C.navy, fontWeight: "700", fontSize: 13 },
  mapWrap: { borderRadius: 14, overflow: "hidden", borderWidth: 1, borderColor: C.line },
  map: { width: "100%", height: 360 },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 8 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  small: { color: C.muted, fontSize: 12 },
  place: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  placeName: { color: C.navy, fontWeight: "700", fontSize: 14 },
});
