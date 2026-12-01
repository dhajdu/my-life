// Who this /life belongs to and where home is, read from env so every install
// is its own person. Server-side only (the vars are not NEXT_PUBLIC_): client
// components get these values as props. Relative imports only, so the offline
// test script can load it.
//
//   LIFE_OWNER_NAME   full name, e.g. "Alex Rivera". Unset: copy reads without a name.
//   LIFE_HOME_CITY    home city, then any other spellings, comma-separated,
//                     e.g. "Lisbon, Lisboa". Unset: home is known by airport only.
//   HOME_AIRPORT      IATA code of the home airport, e.g. LIS.
//   LIFE_TIME_ZONE    IANA time zone for day boundaries, e.g. Europe/Lisbon. Default UTC.
import { airportInfo } from './extract/airports';

const env = (key: string) => (process.env[key] ?? '').trim();

function validTz(tz: string): string | null {
  if (!tz) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

export function ownerName(): string | null {
  return env('LIFE_OWNER_NAME') || null;
}

export function ownerFirstName(): string | null {
  return ownerName()?.split(/\s+/)[0] ?? null;
}

export function homeAirport(): string | null {
  return env('HOME_AIRPORT').toUpperCase() || null;
}

// Every spelling of the home city, lowercased, for matching hotel and leg cities.
export function homeCityAliases(): string[] {
  const names = env('LIFE_HOME_CITY').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const airportCity = airportInfo(homeAirport())?.city.toLowerCase();
  if (airportCity) names.push(airportCity);
  return [...new Set(names)];
}

// The city as the owner names it, e.g. "Lisbon".
export function homeCity(): string | null {
  return env('LIFE_HOME_CITY').split(',')[0]?.trim() || airportInfo(homeAirport())?.city || null;
}

export function lifeTimeZone(): string {
  return validTz(env('LIFE_TIME_ZONE')) ?? airportInfo(homeAirport())?.tz ?? 'UTC';
}

export function homeLatLng(): { lat: number; lng: number } | null {
  const a = airportInfo(homeAirport());
  return a ? { lat: a.lat, lng: a.lng } : null;
}

// "Alex Rivera's", or "the owner's" when no name is set. For LLM prompts.
export function ownerPossessive(): string {
  const n = ownerName();
  return n ? `${n}'s` : "the owner's";
}

// One paragraph for LLM system prompts: who the owner is and where home is.
export function ownerContext(): string {
  const name = ownerName();
  const city = homeCity();
  const airport = homeAirport();
  const parts = [name ? `The owner is ${name}.` : 'There is one owner.'];
  if (city || airport) parts.push(`Home is ${[city, airport && `(airport ${airport})`].filter(Boolean).join(' ')}.`);
  parts.push(`Local day boundaries use the ${lifeTimeZone()} time zone.`);
  return parts.join(' ');
}
