// Date and time helpers for travel, ported from src/components/life/travel/format.ts.
// Leg times are always shown in the leg's own IANA time zone.
import type { Home, Place, Purpose, Trip } from "./types";

export function safeTz(tz: string | null | undefined): string {
  if (!tz) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
}

export const phoneTz = () => safeTz(Intl.DateTimeFormat().resolvedOptions().timeZone);

// YYYY-MM-DD of an instant as seen in `tz`.
export function localDateKey(iso: string, tz: string | null | undefined): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: safeTz(tz), year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

// HH:mm (24h) of an instant as seen in `tz`.
export function localTime(iso: string, tz: string | null | undefined): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: safeTz(tz), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
}

export function todayKey(): string {
  return localDateKey(new Date().toISOString(), phoneTz());
}

function keyToUtc(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((keyToUtc(toKey) - keyToUtc(fromKey)) / 86_400_000);
}

// "Thu, Nov 19" (adds the year when asked).
export function fmtDay(key: string, withYear = false): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) }).format(
    new Date(keyToUtc(key))
  );
}

// "Thu Nov 19 to Mon Nov 23", with years when the trip is not this year.
export function fmtRange(start: string, end: string | null): string {
  const withYear = start.slice(0, 4) !== todayKey().slice(0, 4) || (!!end && end.slice(0, 4) !== start.slice(0, 4));
  const a = fmtDay(start, withYear).replace(",", "");
  if (!end || end === start) return a;
  return `${a} to ${fmtDay(end, withYear).replace(",", "")}`;
}

export function nightsOf(trip: Pick<Trip, "start_on" | "end_on">, capAt?: string): number {
  if (!trip.end_on) return 0;
  const end = capAt && trip.end_on > capAt ? capAt : trip.end_on;
  return Math.max(0, daysBetween(trip.start_on, end));
}

export function isCurrent(trip: Pick<Trip, "start_on" | "end_on">, today = todayKey()): boolean {
  return trip.start_on <= today && (trip.end_on ?? trip.start_on) >= today;
}

export const nightsLabel = (n: number) => `${n} ${n === 1 ? "night" : "nights"}`;

export function countdown(trip: Pick<Trip, "start_on">, today = todayKey()): string {
  const d = daysBetween(today, trip.start_on);
  if (d <= 0) return "Now";
  if (d === 1) return "Tomorrow";
  return `in ${d} days`;
}

export function placeCode(p: Place | null): string {
  if (!p) return "?";
  return p.iata ?? p.city ?? p.name;
}

export function isHome(p: Pick<Place, "iata" | "kind">, home: Home): boolean {
  return p.kind === "home" || (!!p.iata && p.iata === home.iata);
}

export const purposeLabel: Record<Purpose, string> = { business: "Business", eo: "EO", personal: "Holiday", unknown: "Unsorted" };

// Chip colours: [background, ink].
export const purposeTone: Record<Purpose, [string, string]> = {
  business: ["rgba(255,255,255,0.12)", "#F3F5FF"],
  eo: ["#D1458B", "#ffffff"],
  personal: ["#6FF2C1", "#04102D"],
  unknown: ["rgba(255,255,255,0.08)", "#8E97CE"],
};

// "5h 50m" between two instants.
export function fmtDuration(fromIso: string, toIso: string): string {
  const mins = Math.round((Date.parse(toIso) - Date.parse(fromIso)) / 60_000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export type LatLng = { lat: number; lng: number };

export function km(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const EARTH_KM = 40_075;
