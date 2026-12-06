import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { addDays, longDate, today } from "@/lib/dates";
import { getWeek, type Week } from "@/lib/day";
import { EMPTY_FIELDS, entryFields, getEntry, saveDay, weekStart, type DayFields } from "@/lib/journal";
import { last, series, SLUG, type Point } from "@/lib/metrics";
import { getDay, type Day } from "@/lib/nutrition";
import { EditField } from "@/Editor";
import { Todos } from "@/Todos";
import { Bar, C, Card, Err, fmt, Loading, Muted, s, Screen, Stat } from "@/ui";

const DOW = ["M", "T", "W", "T", "F", "S", "S"];

// Today: this week (its goals and a Monday to Sunday strip), the One Thing,
// the to-do list (Today, Upcoming, Done), gratitude and No Holds Barred, then
// the foundation. Text reads first and opens a full-screen editor on tap; each
// field saves like the web's journal.
export default function Today() {
  const router = useRouter();
  const date = today();
  const [fields, setFields] = useState<DayFields>(EMPTY_FIELDS);
  const [week, setWeek] = useState<Week | null>(null);
  const [m, setM] = useState<Record<string, Point[]>>({});
  const [food, setFood] = useState<Day | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [todosKey, setTodosKey] = useState(0);

  const loadWeek = useCallback(() => getWeek(weekStart(date)).then(setWeek).catch(() => undefined), [date]);
  const load = useCallback(async () => {
    setError(null);
    try {
      const [entry, metrics, day] = await Promise.all([getEntry(date).then(entryFields), series([SLUG.recovery, SLUG.sleep, SLUG.strain], 3), getDay(date), loadWeek()]);
      setFields({ ...entry, gratitude: [0, 1, 2].map((i) => entry.gratitude[i] ?? "") });
      setM(metrics);
      setFood(day);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [date, loadWeek]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Each field saves on its own, on top of what's stored now.
  const save = async (patch: Partial<DayFields>) => {
    const next = { ...fields, ...patch };
    await saveDay(date, next);
    setFields(next);
    loadWeek();
  };

  const left = food?.target?.kcal ? food.target.kcal - food.totals.kcal : null;

  return (
    <Screen title="Today" sub={longDate(date)} refreshing={loading} onRefresh={() => { load(); setTodosKey((k) => k + 1); }}>
      {error ? <Err msg={error} /> : null}
      {loading && !food ? <Loading /> : null}

      {week ? <WeekCard week={week} date={date} /> : null}

      <Card title="The One Thing">
        <Label>BUSINESS</Label>
        <EditField label="Business One Thing" value={fields.one_thing} placeholder="The one thing for work today" maxLength={300} onSave={(v) => save({ one_thing: v })} />
        <Label>HEALTH</Label>
        <EditField label="Health One Thing" value={fields.one_thing_health} placeholder="The one thing for health today" maxLength={300} onSave={(v) => save({ one_thing_health: v })} />
      </Card>

      <Card title="To do">
        <Todos key={todosKey} date={date} onChange={loadWeek} />
      </Card>

      <Card title="Gratitude">
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
            <Text style={{ color: C.muted, fontWeight: "700", width: 16, paddingTop: 16 }}>{i + 1}</Text>
            <View style={{ flex: 1 }}>
              <EditField label={`Gratitude ${i + 1}`} value={fields.gratitude[i] ?? ""} placeholder={GRAT[i]} maxLength={500} onSave={(v) => save({ gratitude: fields.gratitude.map((g, j) => (j === i ? v : g)) })} />
            </View>
          </View>
        ))}
      </Card>

      <Card title="No Holds Barred">
        <EditField label="No Holds Barred" value={fields.nhb} placeholder="What's actually on your mind" minLines={3} onSave={(v) => save({ nhb: v })} />
      </Card>

      <Card title="The foundation">
        <View style={s.stats}>
          <Stat label="Recovery" value={fmt(last(m[SLUG.recovery])?.value)} unit="%" />
          <Stat label="Sleep" value={fmt(last(m[SLUG.sleep])?.value, 1)} unit="h" />
          <Stat label="Strain" value={fmt(last(m[SLUG.strain])?.value, 1)} />
        </View>
        <Pressable onPress={() => router.navigate("/food")} style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 8 }}>
          <Text style={{ color: C.text, width: 120 }}>{left !== null ? `${fmt(left)} kcal left` : `${fmt(food?.totals.kcal)} kcal eaten`}</Text>
          <Bar value={food?.totals.kcal ?? 0} max={food?.target?.kcal ?? null} />
        </Pressable>
      </Card>
    </Screen>
  );
}

const GRAT = ["I am grateful for…", "I am looking forward to…", "I feel good about…"];

const Label = ({ children }: { children: string }) => <Text style={{ color: C.muted, fontSize: 12, fontWeight: "700", letterSpacing: 0.5, marginTop: 4 }}>{children}</Text>;

function WeekCard({ week, date }: { week: Week; date: string }) {
  const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const tracks = [
    { key: "health", label: "HEALTH" },
    { key: "business", label: "BUSINESS" },
  ] as const;
  return (
    <Card title="This week" right={<Text style={{ color: C.muted }}>{short(week.monday)} – {short(addDays(week.monday, 6))}</Text>}>
      {week.goals.length ? (
        tracks.map((t) => {
          const gs = week.goals.filter((g) => g.track === t.key);
          return gs.length ? (
            <View key={t.key} style={{ marginBottom: 6 }}>
              <Label>{t.label}</Label>
              {gs.map((g) => (
                <View key={g.id} style={{ flexDirection: "row", gap: 6, alignItems: "flex-start", marginTop: 2 }}>
                  <Ionicons name={g.status === "hit" ? "checkmark-circle" : g.focus ? "flag" : "ellipse-outline"} size={16} color={g.status === "hit" ? C.mintInk : C.blue} style={{ marginTop: 2 }} />
                  <Text style={{ color: C.text, fontSize: 15, flex: 1, fontWeight: g.focus ? "700" : "400" }}>{g.title}</Text>
                </View>
              ))}
            </View>
          ) : null;
        })
      ) : (
        <Muted>No goals set for this week yet (set them on One Thing).</Muted>
      )}
      <View style={{ flexDirection: "row", marginTop: 10, borderTopWidth: 0.5, borderTopColor: C.line, paddingTop: 10 }}>
        {week.days.map((d, i) => {
          const isToday = d.date === date;
          const future = d.date > date;
          return (
            <View key={d.date} style={{ flex: 1, alignItems: "center", opacity: future ? 0.4 : 1 }}>
              <Text style={{ color: C.muted, fontSize: 11, fontWeight: "700" }}>{DOW[i]}</Text>
              <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", marginTop: 3, backgroundColor: isToday ? C.blue : "transparent" }}>
                <Text style={{ color: isToday ? "#fff" : C.navy, fontWeight: "700" }}>{Number(d.date.slice(8))}</Text>
              </View>
              <View style={{ flexDirection: "row", gap: 3, marginTop: 4, height: 6 }}>
                <View style={[styles2.dot, { backgroundColor: d.journal ? C.mintInk : C.line }]} />
                <View style={[styles2.dot, { backgroundColor: d.kcal ? C.blue : C.line }]} />
                <View style={[styles2.dot, { backgroundColor: d.done ? C.magenta : C.line }]} />
              </View>
              <Text style={{ color: C.muted, fontSize: 10, marginTop: 3 }}>{d.done ? `${d.done} done` : " "}</Text>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 12, marginTop: 6 }}>
        <Legend color={C.mintInk} label="Journal" />
        <Legend color={C.blue} label="Food" />
        <Legend color={C.magenta} label="To-dos" />
      </View>
    </Card>
  );
}

const styles2 = { dot: { width: 6, height: 6, borderRadius: 3 } };
const Legend = ({ color, label }: { color: string; label: string }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
    <View style={[styles2.dot, { backgroundColor: color }]} />
    <Text style={{ color: C.muted, fontSize: 11 }}>{label}</Text>
  </View>
);
