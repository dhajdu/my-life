import { useCallback, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { addDays, today as todayKey } from "@/lib/dates";
import {
  TRACKS, addLongGoal, getAreasAndMetrics, getFocus, getLongGoals, monthName, periodOf, short, weekStart,
  type Area, type Focus, type GoalRow, type Horizon, type Metric, type Track,
} from "@/lib/goals";
import { Chips, GoalItem, Line, Page, st } from "@/goals/parts";
import { GoalsTabs } from "@/goals/tabs";
import { Editor } from "@/Editor";
import { useToast } from "@/toast";
import { Button, C, Card, Err, Loading, s } from "@/ui";

// Goals, as /life/goals: the route from today to five years, then one card per
// horizon (this week, the month, the year, five years) to keep them current.
export default function Goals() {
  const router = useRouter();
  const today = todayKey();
  const year = today.slice(0, 4);
  const period = periodOf(today);
  const week = weekStart(today);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [goals, setGoals] = useState<GoalRow[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [metrics, setMetrics] = useState<Metric[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const today = todayKey();
    try {
      const [f, g, am] = await Promise.all([getFocus(today), getLongGoals(periodOf(today), [weekStart(today)]), getAreasAndMetrics()]);
      setFocus(f);
      setGoals(g);
      setAreas(am.areas);
      setMetrics(am.metrics);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const by = (h: string) => goals.filter((g) => g.horizon === h);
  const mName = monthName(period);
  const weekWhen = `${short(week)} to ${short(addDays(week, 6))}`;
  const todayThings = focus?.oneThing?.date === today ? [focus.oneThing.health, focus.oneThing.business].filter(Boolean).length : 0;
  const onTrack = (rows: GoalRow[]) => rows.filter((g) => g.status === "open" || g.status === "hit").length;
  const milestones = [
    { key: "today", label: "Today", when: short(today), total: 2, onTrack: todayThings },
    { key: "week", label: "This week", when: weekWhen, total: by("week").length, onTrack: onTrack(by("week")) },
    { key: "month", label: mName, when: year, total: by("month").length, onTrack: onTrack(by("month")) },
    { key: "year", label: year, when: "this year", total: by("year").length, onTrack: onTrack(by("year")) },
    { key: "vision", label: "Five years", when: `by ${Number(year) + 5}`, total: by("vision").length, onTrack: onTrack(by("vision")) },
  ];
  const journalMonth = focus?.month && focus.month.month.trim().toLowerCase() === mName.toLowerCase() ? focus.month : null;

  const column = (num: number, title: string, when: string, horizon: Horizon, p?: string) => (
    <Column key={horizon} num={num} title={title} when={when} rows={by(horizon)} horizon={horizon} period={p} areas={areas} metrics={metrics} onChanged={load} onError={setError} />
  );

  return (
    <Page title="Goals" sub="Keep them current here. The ladder on The One Thing reads from this board." refreshing={loading && !!focus} onRefresh={load}>
      <GoalsTabs active="goals" />
      {error ? <Err msg={error} /> : null}
      {loading && !focus ? <Loading /> : null}

      {focus ? (
        <>
          <Card>
            {milestones.map((m, i) => (
              <View key={m.key} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 5 }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: i === 0 ? C.blue : C.navy, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: "#fff", fontWeight: "800", fontSize: 12 }}>{i + 1}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.navy, fontWeight: "700" }}>{m.label} <Text style={st.meta}>{m.when}</Text></Text>
                </View>
                <Text style={st.meta}>{m.total === 0 ? "nothing set" : `${m.onTrack} of ${m.total} on track`}</Text>
              </View>
            ))}
            <Text style={[st.meta, { marginTop: 8, fontWeight: "700" }]}>WHERE THE ROUTE GOES</Text>
            <Text style={{ color: C.navy, fontSize: 17, fontWeight: "800" }}>{focus.vision?.statement ?? "No vision statement yet"}</Text>
          </Card>

          {column(2, "This week", weekWhen, "week", week)}
          {column(3, mName, year, "month", period)}
          {column(4, year, "This year", "year")}
          {column(5, "Five years", `By ${Number(year) + 5}`, "vision")}

          <Pressable onPress={() => router.navigate("/one-thing")} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, marginBottom: 12 }}>
            <Text style={[st.muted, { flex: 1 }]}>
              Today&apos;s two One Things are set on <Text style={st.link}>The One Thing</Text>, where the vision statement, the core values and the whole picture also live.
            </Text>
            <Ionicons name="chevron-forward" size={16} color={C.blue} />
          </Pressable>

          {journalMonth ? <JournalMonth month={journalMonth} doing={focus.doing} today={today} /> : null}
        </>
      ) : null}
    </Page>
  );
}

function Column({ num, title, when, rows, horizon, period, areas, metrics, onChanged, onError }: {
  num: number; title: string; when: string; rows: GoalRow[]; horizon: Horizon; period?: string; areas: Area[]; metrics: Metric[]; onChanged: () => void; onError: (m: string) => void;
}) {
  const ordered = [...rows].sort((a, b) => (a.track === b.track ? 0 : a.track === "health" ? -1 : 1));
  const onTrack = rows.filter((g) => g.status === "open" || g.status === "hit").length;
  return (
    <Card title={`${num}  ${title}`} right={<Text style={st.meta}>{when}{rows.length ? ` · ${onTrack} of ${rows.length} on track` : ""}</Text>}>
      {ordered.length === 0 ? <Text style={st.muted}>Nothing set yet.</Text> : ordered.map((g) => <GoalItem key={g.id} goal={g} onChanged={onChanged} onError={onError} showTrack />)}
      <AddForm horizon={horizon} period={period} areas={areas} metrics={metrics} onAdded={onChanged} onError={onError} />
    </Card>
  );
}

const WHAT: Record<Horizon, string> = { vision: "Where I want to be in five years", year: "What this year has to deliver", month: "What this month has to deliver", week: "What this week has to deliver" };

function AddForm({ horizon, period, areas, metrics, onAdded, onError }: { horizon: Horizon; period?: string; areas: Area[]; metrics: Metric[]; onAdded: () => void; onError: (m: string) => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState("");
  const [track, setTrack] = useState<Track | null>(null);
  const [areaId, setAreaId] = useState<string | null>(null);
  const [metricId, setMetricId] = useState<string | null>(null);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <Pressable onPress={() => { setOpen(true); setNaming(true); }} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, marginTop: 4 }}>
        <Ionicons name="add-circle" size={24} color={C.blue} />
        <Text style={st.link}>Add a goal</Text>
      </Pressable>
    );
  }

  const ready = title.trim() && track && areaId;
  const add = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      await addLongGoal({ title, areaId: areaId!, horizon, track: track!, period, metricId, target });
      setTitle("");
      setTarget("");
      setMetricId(null);
      setOpen(false);
      toast("Added");
      onAdded();
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[st.section, { gap: 4 }]}>
      <Pressable
        onPress={() => setNaming(true)}
        accessibilityRole="button"
        style={({ pressed }) => [{ flexDirection: "row", alignItems: "flex-start", gap: 8, borderWidth: 1.5, borderColor: title.trim() ? "#c9d6ea" : C.line, borderStyle: title.trim() ? "solid" : "dashed", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: "#fff", minHeight: 44 }, pressed && { backgroundColor: "#f0f5fd" }]}
      >
        <Text style={{ flex: 1, color: title.trim() ? C.text : C.muted, fontSize: 16, lineHeight: 22 }}>{title.trim() || WHAT[horizon]}</Text>
        <Ionicons name={title.trim() ? "create-outline" : "add"} size={18} color={title.trim() ? C.muted : C.blue} style={{ marginTop: 2 }} />
      </Pressable>
      <Editor
        visible={naming}
        title="The goal"
        value={title}
        placeholder={WHAT[horizon]}
        maxLength={200}
        multiline={false}
        saveLabel="Done"
        onCancel={() => { setNaming(false); if (!title.trim()) setOpen(false); }}
        onSave={(v) => { setTitle(v.trim()); setNaming(false); }}
      />
      <Chips items={TRACKS} value={track} onChange={setTrack} />
      <Text style={st.meta}>Area</Text>
      <Chips items={areas.map((a) => ({ key: a.id, label: a.name }))} value={areaId} onChange={setAreaId} />
      <Text style={st.meta}>Metric (optional)</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={{ flexDirection: "row", gap: 6 }}>
          <Chips items={[{ key: "", label: "No metric" }, ...metrics.map((m) => ({ key: m.id, label: m.unit ? `${m.name} (${m.unit})` : m.name }))]} value={metricId ?? ""} onChange={(v) => setMetricId(v || null)} />
        </View>
      </ScrollView>
      {metricId ? <TextInput style={s.input} value={target} onChangeText={setTarget} placeholder="Target" keyboardType="decimal-pad" /> : null}
      <Button label={busy ? "Adding…" : "Add"} onPress={add} disabled={!ready || busy} />
      <Button label="Cancel" kind="outline" onPress={() => setOpen(false)} disabled={busy} />
    </View>
  );
}

function JournalMonth({ month, doing, today }: { month: NonNullable<Focus["month"]>; doing: Focus["doing"]; today: string }) {
  const [open, setOpen] = useState(false);
  const weekNo = Math.min(5, Math.ceil(Number(today.slice(8, 10)) / 7));
  const closed = month.deals.filter((d) => d.status === "hit").length;
  const head = (t: string) => <Text style={[st.trackHead, { color: C.muted }]}>{t.toUpperCase()}</Text>;
  return (
    <Card>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 }}>
        <Ionicons name={open ? "chevron-down" : "chevron-forward"} size={16} color={C.blue} />
        <Text style={[st.link, { flex: 1 }]} numberOfLines={1}>From the journal · {month.month}</Text>
      </Pressable>
      {open ? (
        <View style={{ marginTop: 6 }}>
          {month.goals.map((g, i) => <Line key={i} status={g.status} text={g.text} />)}
          {month.weeks.length ? head("Week by week") : null}
          {month.weeks.map((w) => <Line key={w.week} status={w.status} text={`Week ${w.week} · ${w.text}${w.week === weekNo ? "  (now)" : ""}`} />)}
          {month.deals.length ? head(`Deals that should close · ${closed} of ${month.deals.length} closed`) : null}
          {month.deals.map((d, i) => <Line key={i} status={d.status} text={d.amount ? `${d.name} · ${d.amount}` : d.name} />)}
          {month.moves.length ? head(`${month.month} moves`) : null}
          {month.moves.map((m, i) => <Line key={i} status={m.status} text={m.text} />)}
          {doing?.items.length ? head(`Doing · ${doing.items.length} open`) : null}
          {doing?.items.slice(0, 12).map((t, i) => <Line key={i} status="open" text={t} />)}
          <Text style={[st.meta, { marginTop: 6 }]}>From the journal, {short(month.date)}. Marks come from the ✅ ❌ 🟡 you type in Notion.</Text>
        </View>
      ) : null}
    </Card>
  );
}
