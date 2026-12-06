// The boarding pass for the next or current trip, ported from
// src/components/life/travel/pass.ts.
import { daysBetween, fmtDay, fmtDuration, localDateKey, localTime, nightsOf, placeCode, purposeLabel } from "./format";
import type { Home, Leg, Place, Trip } from "./types";

export type PassProps = {
  id: string;
  title: string;
  purpose: string;
  place: string;
  from: { code: string; city: string };
  to: { code: string; city: string };
  targetMs: number;
  departDay: string;
  departTime: string | null;
  flight: string | null;
  duration: string | null;
  nights: number | null;
  hotel: string | null;
  checkout: { time: string; hotel: string } | null;
  leaveBy: { code: string; time: string; arrive: string } | null;
  destTz: string | null;
  homeTz: string;
  code: string | null;
  onRoad: { day: number; of: number } | null;
  flightToday: boolean;
};

const cityOf = (p: Place | null | undefined) => p?.city ?? p?.name ?? "";

// Be at the airport two hours before departure, and allow half an hour to get there.
const AT_AIRPORT_MS = 2 * 3_600_000;
const TRANSIT_MS = 30 * 60_000;
const QUARTER_MS = 15 * 60_000;

export const arriveByFor = (flight: Leg) => Date.parse(flight.starts_at) - AT_AIRPORT_MS;
export const leaveByFor = (flight: Leg) => Math.floor((arriveByFor(flight) - TRANSIT_MS) / QUARTER_MS) * QUARTER_MS;

export function flightOn(legs: Leg[], today: string): Leg | undefined {
  return legs.find((l) => l.kind === "flight" && l.status !== "cancelled" && localDateKey(l.starts_at, l.start_tz) === today);
}

// Midnight of a day key on the phone, which keeps the owner's time zone.
function localMidnight(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
}

export function passPropsFor(trip: Trip, legs: Leg[], today: string, home: Home): PassProps {
  const active = legs.filter((l) => l.status !== "cancelled");
  const flights = active.filter((l) => l.kind === "flight");
  const hotels = active.filter((l) => l.kind === "hotel");
  const dayOf = (l: Leg) => localDateKey(l.starts_at, l.start_tz);
  const started = trip.start_on <= today;

  const flight = started ? (flights.find((l) => dayOf(l) === today) ?? flights.find((l) => dayOf(l) > today) ?? flights[0]) : flights[0];
  const hotel = hotels[0];
  const flightIsToday = !!flight && started && dayOf(flight) === today;
  const flightToday = flightIsToday && Date.parse(flight.starts_at) > Date.now();
  const leaving = started ? hotels.find((l) => l.ends_at && localDateKey(l.ends_at, l.end_tz ?? l.start_tz) === today) : undefined;
  const leaveMs = flightToday && flight ? leaveByFor(flight) : null;
  const checkoutMs = leaving ? (leaveMs != null && leaveMs < Date.parse(leaving.ends_at!) ? leaveMs : Date.parse(leaving.ends_at!)) : null;
  const dest = trip.primary?.city ?? trip.primary?.name ?? trip.title;

  return {
    id: trip.id,
    title: trip.title,
    purpose: purposeLabel[trip.purpose],
    place: dest,
    from: flight ? { code: placeCode(flight.origin), city: cityOf(flight.origin) } : { code: home.iata ?? "Home", city: "Home" },
    to: flight ? { code: placeCode(flight.destination), city: cityOf(flight.destination) } : { code: hotel?.destination?.iata ?? dest, city: dest },
    targetMs: flight ? Date.parse(flight.starts_at) : localMidnight(trip.start_on),
    departDay: flightIsToday ? "Today" : fmtDay(flight ? dayOf(flight) : trip.start_on),
    departTime: flight ? `${localTime(flight.starts_at, flight.start_tz)} ${placeCode(flight.origin)}` : null,
    flight: flight ? ([flight.number, flight.provider].find(Boolean) ?? "Flight") : null,
    duration: flight?.ends_at ? fmtDuration(flight.starts_at, flight.ends_at) : null,
    nights: trip.end_on ? nightsOf(trip) : null,
    hotel: hotel ? (hotel.destination?.name ?? hotel.provider) : null,
    checkout:
      leaving && checkoutMs != null
        ? { time: localTime(new Date(checkoutMs).toISOString(), leaving.end_tz ?? leaving.start_tz), hotel: leaving.destination?.name ?? leaving.provider ?? "Hotel" }
        : null,
    leaveBy:
      leaveMs != null && flight
        ? { code: placeCode(flight.origin), time: localTime(new Date(leaveMs).toISOString(), flight.start_tz), arrive: localTime(new Date(arriveByFor(flight)).toISOString(), flight.start_tz) }
        : null,
    destTz: flight?.end_tz ?? hotel?.start_tz ?? null,
    homeTz: home.tz,
    code: flight?.confirmation_code ?? flights.find((l) => l.confirmation_code)?.confirmation_code ?? hotels.find((l) => l.confirmation_code)?.confirmation_code ?? null,
    onRoad: started ? { day: daysBetween(trip.start_on, today) + 1, of: daysBetween(trip.start_on, trip.end_on ?? today) + 1 } : null,
    flightToday,
  };
}
