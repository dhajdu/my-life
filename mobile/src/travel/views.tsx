// The Current and Upcoming travel views, shared by /travel and /travel/upcoming.
import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Stack, useFocusEffect } from "expo-router";
import { C, Card, Err, Loading, Screen } from "@/ui";
import { loadHome, loadLiveTravel } from "./data";
import { daysBetween, fmtDay, localDateKey, placeCode, todayKey } from "./format";
import { flightOn, leaveByFor, passPropsFor } from "./pass";
import { Empty, Itinerary, itineraryDays, Pass, SectionTitle, TravelTabs, TripRow, t } from "./ui";
import type { Home, Leg, Trip } from "./types";

// Loads on mount and again whenever the screen comes back into focus (after an edit).
export function useLoad<T>(load: () => Promise<T>): { data: T | null; loaded: boolean; error: string | null; refreshing: boolean; refresh: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const run = useCallback(() => {
    setRefreshing(true);
    load()
      .then((d) => {
        setData(d);
        setLoaded(true);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setRefreshing(false));
  }, [load]);
  useFocusEffect(run);
  return { data, loaded, error, refreshing, refresh: run };
}

// A bare native header: just the back button, the screen carries the title.
export const TRAVEL_HEADER = { title: "Travel", headerTitle: "", headerShadowVisible: false, headerStyle: { backgroundColor: C.bg } };
// Now, Upcoming, Past and Map are the tab itself: no header band, so they sit
// like every other tab.
export const TRAVEL_TAB = { title: "Travel", headerShown: false };

type Live = { current: Trip | null; upcoming: Trip[]; legs: Leg[]; home: Home; today: string };

async function loadLive(): Promise<Live> {
  const today = todayKey();
  const [live, home] = await Promise.all([loadLiveTravel(today), loadHome()]);
  return { ...live, home, today };
}

// /travel opens on today when a trip is underway, otherwise on what is next.
// /travel/upcoming always shows what is next.
export function LiveTravel({ mode }: { mode: "auto" | "upcoming" }) {
  const { data, error, refreshing, refresh } = useLoad(loadLive);
  const showCurrent = mode === "auto" && !!data?.current;
  return (
    <Screen title="Travel" sub={showCurrent ? "Where you are today" : "Where you are going next"} refreshing={refreshing} onRefresh={refresh}>
      <Stack.Screen options={TRAVEL_TAB} />
      <TravelTabs active={showCurrent ? "current" : "upcoming"} hasCurrent={!!data?.current} />
      {error ? <Err msg={error} /> : null}
      {!data ? (
        error ? null : <Loading />
      ) : showCurrent && data.current ? (
        <CurrentView trip={data.current} legs={data.legs.filter((l) => l.trip_id === data.current!.id)} today={data.today} home={data.home} />
      ) : (
        <UpcomingView trips={data.upcoming} legs={data.legs} today={data.today} home={data.home} />
      )}
    </Screen>
  );
}

function CurrentView({ trip, legs, today, home }: { trip: Trip; legs: Leg[]; today: string; home: Home }) {
  const [showEarlier, setShowEarlier] = useState(false);
  const days = itineraryDays(legs);
  const hasLater = days.some((d) => d > today);
  const hasEarlier = days.some((d) => d < today);
  const homeDay = trip.end_on && trip.end_on > today ? trip.end_on : null;
  return (
    <View>
      <Pass {...passPropsFor(trip, legs, today, home)} />
      <SectionTitle>Today</SectionTitle>
      <Card>
        <TodayOnTrip trip={trip} legs={legs} today={today} />
      </Card>
      {hasLater || homeDay ? (
        <>
          <SectionTitle>Rest of the trip</SectionTitle>
          <Card>{hasLater ? <Itinerary legs={legs} days={(d) => d > today} /> : <Empty>Nothing more booked. Home {fmtDay(homeDay!)}.</Empty>}</Card>
        </>
      ) : null}
      {hasEarlier ? (
        <>
          <Pressable onPress={() => setShowEarlier((v) => !v)} hitSlop={6}>
            <Text style={[t.link2, { fontSize: 14, marginTop: 8 }]}>{showEarlier ? "Hide earlier on this trip" : "Earlier on this trip"}</Text>
          </Pressable>
          {showEarlier ? (
            <Card style={{ opacity: 0.7, marginTop: 6 }}>
              <Itinerary legs={legs} days={(d) => d < today} />
            </Card>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

// Tonight's hotel, then today's bookings.
function TodayOnTrip({ trip, legs, today }: { trip: Trip; legs: Leg[]; today: string }) {
  const hasToday = itineraryDays(legs).includes(today);
  const flight = flightOn(legs, today);
  const leaveBy = flight ? { day: today, ms: leaveByFor(flight), code: placeCode(flight.origin) } : undefined;
  const homeDay = trip.end_on && trip.end_on > today ? trip.end_on : null;
  const stay = legs.find(
    (l) => l.kind === "hotel" && !!l.ends_at && localDateKey(l.starts_at, l.start_tz) <= today && localDateKey(l.ends_at, l.end_tz ?? l.start_tz) > today
  );
  const checkout = stay ? localDateKey(stay.ends_at!, stay.end_tz ?? stay.start_tz) : null;
  return (
    <View>
      {stay && checkout ? (
        <View style={{ marginBottom: 8 }}>
          <Text style={t.stopDetail}>
            Staying at <Text style={{ fontWeight: "700", color: C.navy }}>{stay.destination?.name ?? stay.provider ?? "Hotel"}</Text> · check out{" "}
            {daysBetween(today, checkout) === 1 ? "tomorrow" : fmtDay(checkout)}
          </Text>
          {stay.address ? <Text style={t.small}>{stay.address}</Text> : null}
        </View>
      ) : null}
      {hasToday ? <Itinerary legs={legs} days={(d) => d === today} leaveBy={leaveBy} /> : <Empty>Nothing booked today.{homeDay ? ` Home ${fmtDay(homeDay)}.` : ""}</Empty>}
    </View>
  );
}

function UpcomingView({ trips, legs, today, home }: { trips: Trip[]; legs: Leg[]; today: string; home: Home }) {
  const [next, ...later] = trips;
  if (!next) return <Empty>Trips arrive from Gmail. Nothing upcoming yet.</Empty>;
  const nextLegs = legs.filter((l) => l.trip_id === next.id);
  return (
    <View>
      <Pass {...passPropsFor(next, nextLegs, today, home)} />
      <Card>
        {nextLegs.length > 0 ? <Itinerary legs={nextLegs} /> : <Empty>No bookings attached to this trip yet. Flights and hotels appear as their emails arrive.</Empty>}
      </Card>
      {later.length > 0 ? (
        <>
          <SectionTitle>Later</SectionTitle>
          <Card>
            {later.map((trip) => (
              <View key={trip.id}>
                <Text style={[t.small, { marginTop: 8, fontWeight: "700" }]}>{daysBetween(today, trip.start_on)} days away</Text>
                <TripRow trip={trip} />
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </View>
  );
}
