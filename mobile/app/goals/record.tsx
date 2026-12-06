import { useCallback, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { today as todayKey } from "@/lib/dates";
import {
  buildRecord, clean, getFocus, getLongGoals, getMonthReviews, getPastGoals, goalStatus, gradeTone, hitRate, periodOf,
  type GoalRow, type MonthRecord, type Tally,
} from "@/lib/goals";
import { Line, Page, st } from "@/goals/parts";
import { GoalsTabs } from "@/goals/tabs";
import { C, Card, Err, Loading } from "@/ui";

const TONE = { good: C.mintInk, warn: "#E8A33D", bad: C.magenta, none: C.line };
const mon = (p: string, style: "long" | "short") => new Date(`${p}-01T00:00:00Z`).toLocaleDateString("en-US", { month: style, timeZone: "UTC" });

// The track record, as /life/goals/record: the year month by month, what was
// achieved, and each past month's goals, journal lines and grades.
export default function Record() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  const today = todayKey();
  const period = periodOf(today);
  const year = today.slice(0, 4);
  const [records, setRecords] = useState<MonthRecord[] | null>(null);
  const [achieved, setAchieved] = useState<GoalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [focus, goals, past, reviews] = await Promise.all([getFocus(today), getLongGoals(), getPastGoals(period), getMonthReviews()]);
      setRecords(buildRecord(past, focus.history, reviews, period));
      setAchieved(goals.filter((g) => g.horizon === "year" && g.status === "hit"));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [today, period]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const byPeriod = new Map((records ?? []).map((r) => [r.period, r]));

  return (
    <Page title="Goals" sub="How the months went: what landed, what slipped, and the grades I gave them." refreshing={loading && !!records} onRefresh={load}>
      <GoalsTabs active="record" />
      {error ? <Err msg={error} /> : null}
      {loading && !records ? <Loading /> : null}

      {records ? (
        <>
          <Card title={`${year}, month by month`}>
            <View style={{ flexDirection: "row", gap: 4 }}>
              {Array.from({ length: 12 }, (_, i) => {
                const p = `${year}-${String(i + 1).padStart(2, "0")}`;
                const r = byPeriod.get(p);
                const rate = r ? hitRate(r.tally) : null;
                const bg = p > period ? "transparent" : p === period ? C.blue : rate === null ? "#e6ebf3" : rate >= 0.67 ? C.mintInk : rate >= 0.34 ? "#E8A33D" : C.magenta;
                return (
                  <View key={p} style={{ flex: 1, alignItems: "center", gap: 3 }}>
                    <View style={{ width: "100%", height: 22, borderRadius: 5, backgroundColor: bg, borderWidth: p > period ? 1 : 0, borderColor: C.line }} />
                    <Text style={{ fontSize: 9, color: C.muted }}>{mon(p, "short").slice(0, 1)}</Text>
                  </View>
                );
              })}
            </View>
          </Card>

          <Card title="Achieved this year">
            {achieved.length ? achieved.map((g) => <Line key={g.id} status="hit" text={g.title} sub={g.track === "health" ? "Health" : "Business"} />) : (
              <Text style={st.muted}>Nothing achieved yet this year. The year is young.</Text>
            )}
          </Card>

          <Text style={{ color: C.navy, fontSize: 17, fontWeight: "800", marginTop: 4 }}>Month by month</Text>
          <Text style={[st.meta, { marginBottom: 8 }]}>Goals set in the app, the journal&apos;s Historical block, and the month-end grades</Text>
          {records.length === 0 ? (
            <Card><Text style={st.muted}>No past months on record yet.</Text></Card>
          ) : (
            records.map((r, i) => <MonthCard key={r.period} r={r} initiallyOpen={month ? r.period === month : i === 0} />)
          )}
        </>
      ) : null}
    </Page>
  );
}

function TallyBar({ t }: { t: Tally }) {
  const total = t.hit + t.partial + t.missed + t.open;
  if (!total) return null;
  const part = (n: number, color: string) => (n > 0 ? <View style={{ flex: n, backgroundColor: color }} /> : null);
  return (
    <View style={{ flexDirection: "row", height: 6, borderRadius: 3, overflow: "hidden", marginVertical: 4 }}>
      {part(t.hit, C.mintInk)}
      {part(t.partial, "#E8A33D")}
      {part(t.missed, C.magenta)}
      {part(t.open, "#e6ebf3")}
    </View>
  );
}

function Grade({ g }: { g: string | null }) {
  return (
    <View style={{ minWidth: 26, paddingHorizontal: 4, height: 26, borderRadius: 6, backgroundColor: TONE[gradeTone(g)], alignItems: "center", justifyContent: "center" }}>
      <Text style={{ color: g ? "#fff" : C.muted, fontWeight: "800", fontSize: 12 }}>{g ?? "–"}</Text>
    </View>
  );
}

function MonthCard({ r, initiallyOpen }: { r: MonthRecord; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const t = r.tally;
  const rate = hitRate(t);
  const goalLine = (g: GoalRow, title = g.title) => (
    <Line key={g.id} status={goalStatus(g.status)} text={g.focus ? `The one thing · ${title}` : title} sub={[g.track === "health" ? "Health" : "Business", g.area?.name].filter(Boolean).join(" · ")} />
  );
  return (
    <Card>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
        <View style={{ width: 82 }}>
          <Text style={{ color: C.navy, fontWeight: "800", fontSize: 15 }}>{mon(r.period, "long")}</Text>
          <Text style={st.meta}>{r.period.slice(0, 4)}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <TallyBar t={t} />
          <Text style={st.meta}>
            {t.hit} hit{t.partial ? ` · ${t.partial} partly` : ""} · {t.missed} missed{rate !== null ? ` · ${Math.round(rate * 100)}%` : ""}
          </Text>
        </View>
        <Grade g={r.review?.grade_health ?? null} />
        <Grade g={r.review?.grade_business ?? null} />
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={16} color={C.muted} />
      </Pressable>
      {open ? (
        <View style={{ marginTop: 8 }}>
          {r.review?.headline ? <Text style={{ color: C.text, fontStyle: "italic", marginBottom: 6 }}>{r.review.headline}</Text> : null}
          {r.goals.map((g) => goalLine(g))}
          {r.weekGoals.map((g) => goalLine(g, `Week of ${g.period?.slice(5).replace("-", "/")} · ${g.title}`))}
          {r.lines.length ? (
            <View style={{ marginTop: 6 }}>
              <Text style={[st.trackHead, { color: C.muted }]}>FROM THE JOURNAL</Text>
              {r.lines.map((l, i) => (
                <Text key={i} style={{ color: C.text, fontSize: 14, paddingVertical: 2 }}>
                  {/^\s*[-*]\s/.test(l) ? "• " : ""}
                  {clean(l.replace(/^\s*[-*]\s+/, ""))} {l.includes("✅") ? "✅" : ""}{l.includes("❌") ? "❌" : ""}{l.includes("🟡") ? "🟡" : ""}
                </Text>
              ))}
            </View>
          ) : null}
          {!r.goals.length && !r.weekGoals.length && !r.lines.length ? <Text style={st.muted}>Nothing recorded for this month.</Text> : null}
        </View>
      ) : null}
    </Card>
  );
}
