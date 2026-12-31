import { useCallback, useState } from "react";
import { Linking, Pressable, RefreshControl, ScrollView, Text, TextInput, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { supabase } from "@/auth/supabase";
import { addDays, today } from "@/lib/dates";
import {
  doneByDay, entryFields, getDayNumber, getEntry, getRoutine, getWeekGoals, isDateKey, saveDay, weekStart,
  type DayFields, type JournalEntry, type RoutineStep, type WeekGoal,
} from "@/lib/journal";
import { readingFor, type Reading } from "@shared/readings";
import { SLUG, setValue } from "@/lib/metrics";
import { EditField } from "@/Editor";
import { useToast } from "@/toast";
import { Todos } from "@/Todos";
import { C, Card, Err, fmt, Loading, Muted, s, Stat } from "@/ui";

const GRAT = ["I am grateful for…", "I am looking forward to…", "I feel good about…"];

// One journal day, as /life/journal/[date]: the foundation (weight and Whoop),
// the One Thing for health and business beside this week's commitments, the
// day's two short readings (src/lib/life/shared/readings.ts),
// morning gratitude and No Holds Barred (each reads first, opens a full-screen
// editor on tap and saves on Save), then the little things: Today, Upcoming
// and Done (src/Todos.tsx).
export default function JournalDay() {
  const router = useRouter();
  const { date: raw } = useLocalSearchParams<{ date: string }>();
  const now = today();
  const date = isDateKey(raw) && raw <= now ? raw : null;

  const [entry, setEntry] = useState<JournalEntry | null>(null);
  const [f, setF] = useState<DayFields | null>(null);
  const [dayNo, setDayNo] = useState<number | null>(null);
  const [weight, setWeight] = useState("");
  const [whoop, setWhoop] = useState<Record<string, number>>({});
  const [week, setWeek] = useState<WeekGoal[]>([]);
  const [perDay, setPerDay] = useState<Map<string, number>>(new Map());
  const [routine, setRoutine] = useState<RoutineStep[]>([]);
  const [showRoutine, setShowRoutine] = useState(false);
  const [loading, setLoading] = useState(true);
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);

  const loadDone = useCallback(async () => {
    if (date) setPerDay(await doneByDay(date));
  }, [date]);

  const load = useCallback(async () => {
    if (!date) return;
    setError(null);
    try {
      const [e, n, m, w, r] = await Promise.all([
        getEntry(date),
        getDayNumber(date),
        supabase().from("measurements").select("value, metrics!inner(slug)").in("metrics.slug", [SLUG.weight, SLUG.recovery, SLUG.sleep, SLUG.strain]).eq("measured_on", date),
        getWeekGoals(date),
        getRoutine(),
        loadDone(),
      ]);
      setEntry(e);
      setF(entryFields(e));
      setDayNo(n);
      const vals = bySlug(m.data);
      setWhoop(vals);
      setWeight(vals[SLUG.weight] !== undefined ? String(vals[SLUG.weight]) : "");
      setWeek(w);
      setRoutine(r);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [date, loadDone, setWeight]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // One field at a time, on top of what's stored.
  const edit = async (patch: Partial<DayFields>) => {
    if (!date) return;
    const next = { ...(f ?? entryFields(entry)), ...patch };
    await saveDay(date, next);
    setF(next);
  };

  const saveWeight = async () => {
    if (!date || !weight.trim()) return;
    const kg = Number(weight.replace(",", "."));
    if (!Number.isFinite(kg) || kg < 30 || kg > 250) return setError("Weight must be in kg, between 30 and 250.");
    try {
      await setValue(SLUG.weight, date, kg);
      toast("Weight saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  if (!date) {
    return (
      <View style={s.scroll}>
        <Stack.Screen options={{ title: "Journal" }} />
        <Err msg="No journal page for that date." />
      </View>
    );
  }

  const isToday = date === now;
  const long = new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
  const ws = weekStart(date);
  const daysLeft = ws === weekStart(now) ? Math.round((Date.parse(`${addDays(ws, 6)}T00:00:00Z`) - Date.parse(`${now}T00:00:00Z`)) / 86_400_000) : null;
  const month = date.slice(0, 7);
  const monthDays = Array.from({ length: 31 }, (_, i) => addDays(`${month}-01`, i)).filter((d) => d.startsWith(month));
  const most = Math.max(1, ...perDay.values());
  const monthTotal = [...perDay.values()].reduce((a, b) => a + b, 0);
  const fromNotion = !!entry && !entry.fields;
  const reading = readingFor(date);
  const g = f?.gratitude ?? ["", "", ""];

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Stack.Screen
        options={{
          title: isToday ? "Today" : new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }),
          headerRight: () => (
            <View style={{ flexDirection: "row", gap: 18 }}>
              <Pressable hitSlop={10} onPress={() => router.replace(`/journal/${addDays(date, -1)}`)}><Ionicons name="chevron-back" size={22} color={C.blue} /></Pressable>
              {!isToday ? <Pressable hitSlop={10} onPress={() => router.replace(`/journal/${now}`)}><Text style={{ color: C.blue, fontWeight: "700", fontSize: 16 }}>Today</Text></Pressable> : null}
              {addDays(date, 1) <= now ? <Pressable hitSlop={10} onPress={() => router.replace(`/journal/${addDays(date, 1)}`)}><Ionicons name="chevron-forward" size={22} color={C.blue} /></Pressable> : null}
            </View>
          ),
        }}
      />
      <Text style={s.title}>{long}</Text>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 12 }}>
        <Muted>{dayNo ? `Day ${dayNo} of the routine` : " "}</Muted>
      </View>
      {error ? <Err msg={error} /> : null}
      {loading && !f ? <Loading /> : null}

      {f ? (
        <>
          <Card title="The foundation">
            <View style={s.stats}>
              <Stat label="Recovery" value={fmt(whoop[SLUG.recovery])} unit="%" />
              <Stat label="Sleep" value={fmt(whoop[SLUG.sleep], 1)} unit="h" />
              <Stat label="Strain" value={fmt(whoop[SLUG.strain], 1)} />
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 }}>
              <Text style={{ color: C.text, fontSize: 15 }}>Weight</Text>
              <TextInput style={[s.input, { flex: 1 }]} value={weight} onChangeText={setWeight} onEndEditing={saveWeight} keyboardType="decimal-pad" placeholder="kg" returnKeyType="done" />
              <Text style={{ color: C.muted }}>kg</Text>
            </View>
          </Card>

          <Card title={`The one thing ${isToday ? "today" : "that day"}`}>
            <Label text="HEALTH" color={C.mintInk} />
            <EditField label="Health One Thing" value={f.one_thing_health} onSave={(v) => edit({ one_thing_health: v })} maxLength={300} placeholder="The one thing for my health today" />
            <Label text="BUSINESS" color={C.blue} />
            <EditField label="Business One Thing" value={f.one_thing} onSave={(v) => edit({ one_thing: v })} maxLength={300} placeholder="The one thing that makes everything else easier" />
          </Card>

          <Card title={isToday ? "This week" : "That week"} right={<Muted>{daysLeft === null ? `From ${new Date(`${ws}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}` : daysLeft === 0 ? "Last day" : `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`}</Muted>}>
            {(["health", "business"] as const).map((track) => {
              const rows = week.filter((x) => x.track === track);
              return (
                <View key={track} style={{ marginBottom: 6 }}>
                  <Label text={track.toUpperCase()} color={track === "health" ? C.mintInk : C.blue} />
                  {rows.length ? rows.map((x) => <Text key={x.id} style={{ color: x.status === "hit" ? C.mintInk : x.status === "missed" ? C.magenta : C.text, fontSize: 15, textDecorationLine: x.status === "hit" ? "line-through" : "none" }}>{x.title}</Text>) : <Muted>Not set yet</Muted>}
                </View>
              );
            })}
          </Card>

          {reading ? <DailyReading reading={reading} /> : null}

          <Card title="Morning gratitude">
            {[0, 1, 2].map((i) => (
              <View key={i} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start", marginBottom: 8 }}>
                <Text style={{ color: C.muted, fontWeight: "700", paddingTop: 16, width: 14 }}>{i + 1}</Text>
                <View style={{ flex: 1 }}><EditField label={`Gratitude ${i + 1}`} value={g[i] ?? ""} onSave={(v) => edit({ gratitude: [0, 1, 2].map((j) => (j === i ? v : g[j] ?? "")) })} maxLength={500} placeholder={GRAT[i]} /></View>
              </View>
            ))}
          </Card>

          <Card title="No holds barred">
            <EditField label="No Holds Barred" value={f.nhb} onSave={(v) => edit({ nhb: v })} minLines={4} placeholder="What is actually on your mind" />
          </Card>
          {fromNotion ? <Muted>This day came from Notion. Changing a field keeps your own copy here; the synced text stays below.</Muted> : null}
        </>
      ) : null}

      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 14, marginBottom: 8 }}>
        <Text style={{ color: C.navy, fontSize: 20, fontWeight: "800" }}>The little things</Text>
        <View style={{ alignItems: "flex-end" }}>
          <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 1.5, height: 24 }}>
            {monthDays.map((d) => {
              const n = perDay.get(d) ?? 0;
              return <View key={d} style={{ width: 3, height: n ? Math.max(4, Math.round((n / most) * 24)) : 2, backgroundColor: d === date ? C.magenta : d > now ? C.line : C.blue, borderRadius: 1 }} />;
            })}
          </View>
          <Muted>{monthTotal} done in {new Date(`${month}-01T12:00:00Z`).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" })}</Muted>
        </View>
      </View>

      <Card>
        <Todos date={date} isToday={isToday} onChange={loadDone} />
      </Card>

      {routine.length ? (
        <Card title="Daily routine" right={<Pressable hitSlop={10} onPress={() => setShowRoutine((v) => !v)}><Text style={{ color: C.blue, fontWeight: "700" }}>{showRoutine ? "Hide" : "Show"}</Text></Pressable>}>
          {showRoutine ? routine.map((st, i) => (
            <View key={i} style={{ flexDirection: "row", gap: 10, paddingVertical: 4 }}>
              <Text style={{ color: C.muted, width: 92, fontVariant: ["tabular-nums"] }}>{st.time}</Text>
              <Text style={{ color: C.text, flex: 1 }}>{st.activity}</Text>
            </View>
          )) : null}
        </Card>
      ) : null}

      {fromNotion && entry?.body_md.trim() ? (
        <Card title="As synced from Notion">
          <Text style={{ color: C.text, fontSize: 14, lineHeight: 20 }}>{entry.body_md.replace(/\*\*/g, "").replace(/^#+\s*/gm, "")}</Text>
        </Card>
      ) : null}
    </ScrollView>
  );
}

// measurements rows joined to metrics(slug) → { slug: value }.
function bySlug(rows: unknown): Record<string, number> {
  const vals: Record<string, number> = {};
  for (const row of (rows ?? []) as { value: number; metrics: { slug: string } | { slug: string }[] }[]) {
    const slug = Array.isArray(row.metrics) ? row.metrics[0]?.slug : row.metrics.slug;
    if (slug) vals[slug] = Number(row.value);
  }
  return vals;
}

function Label({ text, color }: { text: string; color: string }) {
  return <Text style={{ color, fontSize: 12, fontWeight: "700", marginTop: 8, marginBottom: 4 }}>{text}</Text>;
}

// One passage on power and one true dog story, the same pair as the website.
function DailyReading({ reading: { law, power, dog } }: { reading: Reading }) {
  const para = { color: C.text, fontSize: 16, lineHeight: 24, marginBottom: 10 };
  return (
    <>
      <Card>
        <Text style={{ color: C.blue, fontSize: 13, fontWeight: "700" }}>Power · Law {law}</Text>
        <Text accessibilityRole="header" style={{ color: C.navy, fontSize: 19, fontWeight: "800", marginTop: 4, marginBottom: 8 }}>{power.title}</Text>
        {power.body.map((p) => <Text key={p} style={para}>{p}</Text>)}
        <Text style={{ color: C.mintInk, fontSize: 16, lineHeight: 24, fontWeight: "600" }}>{power.tryIt}</Text>
      </Card>
      <Card>
        <Text style={{ color: C.magenta, fontSize: 13, fontWeight: "700" }}>The dog did that</Text>
        <Text accessibilityRole="header" style={{ color: C.navy, fontSize: 19, fontWeight: "800", marginTop: 4, marginBottom: 8 }}>{dog.title}</Text>
        {dog.body.map((p) => <Text key={p} style={para}>{p}</Text>)}
        <Pressable accessibilityRole="link" hitSlop={10} onPress={() => Linking.openURL(dog.url).catch(() => undefined)}>
          <Text style={{ color: C.muted, fontSize: 14 }}>True story, {dog.year}. <Text style={{ color: C.blue, fontWeight: "600" }}>Read it at {dog.source}</Text></Text>
        </Pressable>
      </Card>
    </>
  );
}
