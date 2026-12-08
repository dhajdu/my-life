// Travel building blocks: tabs, chips, trip rows, the itinerary and the boarding pass.
import { useEffect, useState, type ReactNode } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { C } from "@/ui";
import { FlapText } from "@/neon";
import { daysBetween, fmtDuration, fmtRange, localDateKey, localTime, nightsLabel, nightsOf, placeCode, purposeLabel, purposeTone } from "./format";
import type { PassProps } from "./pass";
import type { Leg, LegKind, Purpose, Trip } from "./types";

// ---------- Tabs ----------

const TABS = [
  { key: "current", label: "Now", path: "/travel" },
  { key: "upcoming", label: "Upcoming", path: "/travel/upcoming" },
  { key: "past", label: "Past", path: "/travel/past" },
  { key: "map", label: "Map", path: "/travel/map" },
] as const;
export type TravelTab = (typeof TABS)[number]["key"];

// Current is live only while a trip is underway; at home it stays in place, dimmed.
export function TravelTabs({ active, hasCurrent }: { active: TravelTab; hasCurrent: boolean }) {
  const router = useRouter();
  return (
    <View style={t.tabs}>
      {TABS.map((tab) => {
        const off = tab.key === "current" && !hasCurrent;
        const on = tab.key === active;
        return (
          <Pressable key={tab.key} disabled={off || on} onPress={() => router.replace(tab.path)} style={[t.tab, on && t.tabOn]}>
            <Text numberOfLines={1} style={[t.tabText, on && { color: C.onAccent }, off && { opacity: 0.4 }]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- Small pieces ----------

export function Chip({ children, tone }: { children: ReactNode; tone?: [string, string] }) {
  const [bg, ink] = tone ?? [C.raised, C.muted];
  return (
    <View style={[t.chip, { backgroundColor: bg }]}>
      <Text style={[t.chipText, { color: ink }]}>{children}</Text>
    </View>
  );
}

export const PurposeChip = ({ purpose }: { purpose: Purpose }) => <Chip tone={purposeTone[purpose]}>{purposeLabel[purpose]}</Chip>;

export function Empty({ children }: { children: ReactNode }) {
  return <Text style={t.empty}>{children}</Text>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <Text style={t.section}>{children}</Text>;
}

export function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    Haptics.selectionAsync().catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <Pressable onPress={copy} style={t.code} accessibilityLabel={`Copy confirmation code ${code}`}>
      <Text style={t.codeText}>{code}</Text>
      <Text style={t.codeHint}>{copied ? "Copied" : "Copy"}</Text>
    </Pressable>
  );
}

// One-line trip summary, opening the trip.
export function TripRow({ trip }: { trip: Trip }) {
  const router = useRouter();
  return (
    <Pressable onPress={() => router.push(`/travel/${trip.id}`)} style={({ pressed }) => [t.row, pressed && { opacity: 0.6 }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={t.rowTitle} numberOfLines={1}>{trip.title}</Text>
        <Text style={t.rowSub}>
          {fmtRange(trip.start_on, trip.end_on)}
          {trip.end_on ? ` · ${nightsLabel(nightsOf(trip))}` : ""}
        </Text>
      </View>
      <PurposeChip purpose={trip.purpose} />
    </Pressable>
  );
}

// ---------- Itinerary ----------

type Item = { key: string; day: string; at: number; leg: Leg; variant: "move" | "checkin" | "checkout" | "event" };

const ICON: Record<LegKind, keyof typeof Ionicons.glyphMap> = { flight: "airplane", hotel: "bed", train: "train", car: "car", event: "ticket" };
const LONGEST_MIN = 14 * 60;
const MAX_DOTS = 14;

function buildItems(legs: Leg[]): Item[] {
  const items: Item[] = [];
  for (const leg of legs) {
    const start = { key: `${leg.id}-s`, day: localDateKey(leg.starts_at, leg.start_tz), at: Date.parse(leg.starts_at), leg };
    if (leg.kind === "hotel") {
      items.push({ ...start, variant: "checkin" });
      if (leg.ends_at) {
        items.push({ key: `${leg.id}-e`, day: localDateKey(leg.ends_at, leg.end_tz ?? leg.start_tz), at: Date.parse(leg.ends_at), leg, variant: "checkout" });
      }
    } else {
      items.push({ ...start, variant: leg.kind === "event" ? "event" : "move" });
    }
  }
  return items.sort((a, b) => (a.day === b.day ? a.at - b.at : a.day < b.day ? -1 : 1));
}

export function itineraryDays(legs: Leg[]): string[] {
  return [...new Set(buildItems(legs).map((i) => i.day))];
}

function gmailUrl(leg: Leg): string | null {
  const src = leg.source;
  if (!src || src.sources?.slug !== "gmail" || !src.external_id) return null;
  return `https://mail.google.com/mail/u/0/#all/${encodeURIComponent(src.external_id)}`;
}

export type LeaveBy = { day: string; ms: number; code: string };

function ItemRow({ item, muted, leaveBy }: { item: Item; muted?: boolean; leaveBy?: LeaveBy }) {
  const [showSource, setShowSource] = useState(false);
  const { leg, variant } = item;
  const startTime = localTime(leg.starts_at, leg.start_tz);
  const endTz = leg.end_tz ?? leg.start_tz;
  const hotelName = leg.destination?.name ?? leg.provider ?? "Hotel";

  let headline: string;
  let shift = 0;
  let detail: string[] = [];
  if (variant === "move") {
    shift = leg.ends_at ? daysBetween(item.day, localDateKey(leg.ends_at, endTz)) : 0;
    headline = `${placeCode(leg.origin)} ${startTime} → ${placeCode(leg.destination)}${leg.ends_at ? ` ${localTime(leg.ends_at, endTz)}` : ""}`;
    detail = [leg.number, leg.provider].filter((x): x is string => !!x);
  } else if (variant === "checkin") {
    headline = `Check in · ${hotelName}`;
    detail = [`from ${startTime}`];
  } else if (variant === "checkout") {
    headline = `Check out · ${hotelName}`;
    const early = leaveBy && leaveBy.day === item.day && leaveBy.ms < item.at;
    detail = early ? [`by ${localTime(new Date(leaveBy.ms).toISOString(), endTz)}`, `then leave for ${leaveBy.code}`] : [`by ${localTime(leg.ends_at!, endTz)}`];
  } else {
    headline = leg.provider ?? leg.destination?.name ?? "Event";
    detail = [startTime, leg.destination?.name !== headline ? leg.destination?.name : null].filter((x): x is string => !!x);
  }

  const first = variant !== "checkout";
  const mail = gmailUrl(leg);
  const minutes = variant === "move" && leg.ends_at ? (Date.parse(leg.ends_at) - Date.parse(leg.starts_at)) / 60_000 : 0;
  const nights = variant === "checkin" && leg.ends_at ? daysBetween(item.day, localDateKey(leg.ends_at, endTz)) : 0;

  return (
    <View style={[t.stop, muted && { opacity: 0.6 }]}>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={t.stopIcon}>
          <Ionicons name={ICON[leg.kind]} size={15} color={C.blue} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[t.stopHead, muted && { textDecorationLine: "line-through" }]}>
            {headline}
            {shift !== 0 ? <Text style={{ color: C.magenta, fontSize: 11 }}> {shift > 0 ? `+${shift}` : shift}</Text> : null}
          </Text>
          {detail.length > 0 ? <Text style={t.stopDetail}>{detail.join(" · ")}</Text> : null}
          {variant === "checkin" && leg.address ? <Text style={t.small}>{leg.address}</Text> : null}
        </View>
      </View>
      {minutes > 0 ? (
        <View style={t.dur}>
          <Text style={t.small}>{placeCode(leg.origin)}</Text>
          <View style={t.durTrack}>
            <View style={[t.durFill, { width: `${Math.min(100, Math.max(8, (minutes / LONGEST_MIN) * 100))}%` }]} />
          </View>
          <Text style={t.small}>{fmtDuration(leg.starts_at, leg.ends_at!)}</Text>
        </View>
      ) : null}
      {nights > 0 ? (
        <View style={t.nights}>
          {Array.from({ length: Math.min(nights, MAX_DOTS) }, (_, i) => (
            <View key={i} style={t.nightDot} />
          ))}
          <Text style={[t.small, { marginLeft: 4 }]}>{nightsLabel(nights)}</Text>
        </View>
      ) : null}
      {leg.status === "changed" || (first && leg.confirmation_code) ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6, alignItems: "center" }}>
          {first && leg.confirmation_code ? <CopyCode code={leg.confirmation_code} /> : null}
          {leg.status === "changed" ? <Chip tone={[C.blue, "#fff"]}>Changed</Chip> : null}
        </View>
      ) : null}
      {first && leg.source ? (
        <View style={{ marginTop: 4 }}>
          <Pressable onPress={() => setShowSource((v) => !v)} hitSlop={6}>
            <Text style={t.link2}>{showSource ? "Hide source email" : "Source email"}</Text>
          </Pressable>
          {showSource ? (
            <View style={t.source}>
              <Text style={[t.stopDetail, { fontWeight: "700", color: C.navy }]}>{leg.source.subject ?? "(no subject)"}</Text>
              {leg.source.from ? <Text style={t.small}>{leg.source.from}</Text> : null}
              {mail ? (
                <Pressable onPress={() => Linking.openURL(mail)} hitSlop={6}>
                  <Text style={[t.link2, { color: C.blue, fontWeight: "700", marginTop: 4 }]}>Open in Gmail</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

// `days` narrows the view to the days it accepts (today only, the rest of the trip).
export function Itinerary({ legs, muted, days: keep, leaveBy }: { legs: Leg[]; muted?: boolean; days?: (day: string) => boolean; leaveBy?: LeaveBy }) {
  const items = buildItems(legs).filter((i) => !keep || keep(i.day));
  const days: { day: string; items: Item[] }[] = [];
  for (const item of items) {
    const last = days[days.length - 1];
    if (last && last.day === item.day) last.items.push(item);
    else days.push({ day: item.day, items: [item] });
  }
  const showYear = new Set(days.map((d) => d.day.slice(0, 4))).size > 1;
  return (
    <View>
      {days.map((d) => {
        const at = new Date(`${d.day}T00:00:00Z`);
        const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o }).format(at);
        return (
          <View key={d.day} style={t.day}>
            <View style={t.date}>
              <Text style={t.dow}>{part({ weekday: "short" })}</Text>
              <Text style={t.dnum}>{part({ day: "numeric" })}</Text>
              <Text style={t.dow}>
                {part({ month: "short" })}
                {showYear ? ` ${d.day.slice(2, 4)}` : ""}
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              {d.items.map((item) => (
                <ItemRow key={item.key} item={item} muted={muted} leaveBy={leaveBy} />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ---------- Boarding pass ----------

const pad = (n: number) => String(n).padStart(2, "0");

function offsetMinutes(tz: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at);
  const get = (k: string) => Number(parts.find((p) => p.type === k)?.value);
  return (Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute")) - at.getTime()) / 60_000;
}

function shiftLabel(destTz: string, homeTz: string, at: Date): string {
  const h = Math.round((offsetMinutes(destTz, at) - offsetMinutes(homeTz, at)) / 30) / 2;
  if (h === 0) return "same as home";
  return `${h > 0 ? "+" : ""}${h}h vs home`;
}

export function Pass(p: PassProps) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const left = Math.max(0, Math.floor((p.targetMs - now) / 1000));
  const days = Math.floor(left / 86400);
  const sameDay = days === 0;
  const big = sameDay ? Math.floor(left / 3600) : days;
  const unit = sameDay ? (big === 1 ? "hour" : "hours") : big === 1 ? "day" : "days";
  const clock = sameDay
    ? `${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`
    : `${pad(Math.floor((left % 86400) / 3600))}:${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`;
  const showRing = !!p.onRoad && !(p.flightToday && left > 0);
  const there = p.destTz ? new Intl.DateTimeFormat("en-GB", { timeZone: p.destTz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now) : null;

  const fields: { k: string; v: string; small?: string | null }[] = [{ k: "Depart", v: p.departDay, small: p.departTime }];
  if (p.flight) fields.push({ k: "Flight", v: p.flight, small: p.duration });
  if (p.checkout) fields.push({ k: "Check out", v: p.checkout.time, small: p.checkout.hotel });
  else if (p.nights != null) fields.push({ k: "Nights", v: String(p.nights), small: p.hotel });
  if (p.leaveBy) fields.push({ k: `Leave for ${p.leaveBy.code}`, v: p.leaveBy.time, small: `at ${p.leaveBy.code} by ${p.leaveBy.arrive}` });
  else if (p.destTz && there) fields.push({ k: `${p.to.city} now`, v: there, small: shiftLabel(p.destTz, p.homeTz, new Date(now)) });

  return (
    <Pressable onPress={() => router.push(`/travel/${p.id}`)} style={t.pass}>
      <Text style={t.passLabel}>
        {p.onRoad ? "On the road" : "Next trip"} · {p.purpose}
      </Text>
      <Text style={t.passTitle} numberOfLines={2}>{p.title}</Text>

      <View style={t.route}>
        <View style={{ flex: 1 }}>
          <FlapText text={p.from.code} size={26} />
          <Text style={t.routeCity} numberOfLines={1}>{p.from.city}</Text>
        </View>
        <Ionicons name="airplane" size={22} color={C.yellow} style={{ textShadowColor: C.yellow, textShadowRadius: 10 }} />
        <View style={{ flex: 1, alignItems: "flex-end" }}>
          <FlapText text={p.to.code} size={26} />
          <Text style={t.routeCity} numberOfLines={1}>{p.to.city}</Text>
        </View>
      </View>

      <View style={t.fields}>
        {fields.map((f) => (
          <View key={f.k} style={t.field}>
            <Text style={t.fieldK}>{f.k}</Text>
            <Text style={t.fieldV}>{f.v}</Text>
            {f.small ? <Text style={t.fieldS} numberOfLines={1}>{f.small}</Text> : null}
          </View>
        ))}
      </View>

      <View style={t.stub}>
        {showRing && p.onRoad ? (
          <View>
            <Text style={t.passLabel}>Today in {p.place}</Text>
            <Text style={t.big}>
              Day {p.onRoad.day}
              <Text style={t.bigUnit}> of {p.onRoad.of}</Text>
            </Text>
          </View>
        ) : (
          <View>
            <Text style={t.passLabel}>{p.flight ? "Wheels up in" : "Leaving in"}</Text>
            <Text style={t.big}>
              {big}
              <Text style={t.bigUnit}> {unit}</Text>
            </Text>
            <Text style={t.clock}>{clock}</Text>
          </View>
        )}
        {p.code ? <CopyCode code={p.code} /> : null}
      </View>
    </Pressable>
  );
}

export const t = StyleSheet.create({
  // The same pill row as the One Thing's Ladder | Edit goals | Track record.
  tabs: { flexDirection: "row", backgroundColor: C.raised, borderRadius: 999, padding: 3, marginBottom: 12 },
  tab: { flex: 1, minHeight: 40, justifyContent: "center", alignItems: "center", paddingVertical: 8, borderRadius: 999 },
  tabOn: { backgroundColor: C.mint },
  tabText: { color: C.navy, fontWeight: "700" },
  chip: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, alignSelf: "flex-start" },
  chipText: { fontSize: 12, fontWeight: "700" },
  empty: { color: C.muted, fontSize: 14, paddingVertical: 12, lineHeight: 20 },
  section: { color: C.navy, fontSize: 17, fontWeight: "800", marginTop: 18, marginBottom: 8 },
  code: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: C.raised, borderWidth: 1, borderColor: C.line, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, alignSelf: "flex-start" },
  codeText: { fontFamily: "Menlo", fontSize: 13, fontWeight: "700", color: C.navy },
  codeHint: { fontSize: 12, color: C.muted },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowTitle: { color: C.navy, fontWeight: "700", fontSize: 15 },
  rowSub: { color: C.muted, fontSize: 12, marginTop: 2 },
  day: { flexDirection: "row", gap: 12, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  date: { width: 42, alignItems: "center" },
  dow: { color: C.muted, fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  dnum: { color: C.navy, fontSize: 22, fontWeight: "800" },
  stop: { paddingVertical: 6 },
  stopIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: C.blueSoft, alignItems: "center", justifyContent: "center", marginTop: 1 },
  stopHead: { color: C.navy, fontWeight: "700", fontSize: 15 },
  stopDetail: { color: C.text, fontSize: 14 },
  small: { color: C.muted, fontSize: 12 },
  link2: { color: C.muted, fontSize: 12, paddingVertical: 2 },
  source: { backgroundColor: C.raised, borderRadius: 8, padding: 10, marginTop: 4 },
  dur: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6, marginLeft: 36 },
  durTrack: { flex: 1, height: 4, borderRadius: 2, backgroundColor: C.raised, overflow: "hidden" },
  durFill: { height: "100%", backgroundColor: C.blue, borderRadius: 2 },
  nights: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 6, marginLeft: 36, flexWrap: "wrap" },
  nightDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.mint },
  pass: { backgroundColor: C.deep, borderRadius: 22, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: "rgba(61,139,255,0.55)", shadowColor: C.blue, shadowOpacity: 0.5, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } },
  passLabel: { color: C.mint, fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6 },
  passTitle: { color: "#fff", fontSize: 20, fontWeight: "800", marginTop: 4 },
  route: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 14 },
  routeCity: { color: "#a9b5cf", fontSize: 12 },
  fields: { flexDirection: "row", flexWrap: "wrap", marginTop: 14, rowGap: 10 },
  field: { width: "50%", paddingRight: 8 },
  fieldK: { color: "#a9b5cf", fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  fieldV: { color: "#fff", fontSize: 16, fontWeight: "700", marginTop: 2 },
  fieldS: { color: "#a9b5cf", fontSize: 12 },
  stub: { borderTopWidth: 1, borderTopColor: "#22304f", borderStyle: "dashed", marginTop: 14, paddingTop: 12, flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", gap: 12 },
  big: { color: "#fff", fontSize: 40, fontWeight: "900" },
  bigUnit: { fontSize: 15, fontWeight: "700", color: "#a9b5cf" },
  clock: { color: C.mint, fontFamily: "Menlo", fontSize: 15, fontWeight: "700" },
});
