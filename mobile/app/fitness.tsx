import { useCallback, useState } from "react";
import { Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { addDays, today } from "@/lib/dates";
import { avg, last, series, SLUG, type Point } from "@/lib/metrics";
import { getWorkouts, KIND_LABEL, KINDS, type Workout } from "@/lib/training";
import { Bars } from "@/Spark";
import { KIND_COLOR, useLogWorkout, WorkoutRow } from "@/WorkoutRow";
import { Button, C, Card, Err, fmt, Loading, Muted, Row, s, Stat } from "@/ui";
import { Page } from "@/business/ui";

const zone = (r: number) => (r >= 67 ? { word: "Recovered", color: C.mintInk } : r >= 34 ? { word: "Adequate", color: "#b07a00" } : { word: "Run down", color: C.magenta });

// Fitness: how ready I am (Whoop recovery, HRV, resting heart rate), how hard
// I went (strain), and my training: coached sessions, tennis and
// pickleball from the sync, plus any I log here.
export default function Fitness() {
  const router = useRouter();
  const [m, setM] = useState<Record<string, Point[]>>({});
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const date = today();

  const load = useCallback(async () => {
    setError(null);
    try {
      const [ms, ws] = await Promise.all([series([SLUG.recovery, SLUG.strain, SLUG.hrv, SLUG.rhr, SLUG.steps], 30), getWorkouts(addDays(today(), -29))]);
      setM(ms);
      setWorkouts(ws);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const rec = last(m[SLUG.recovery]);
  const z = rec ? zone(rec.value) : null;
  const weekCount = (workouts ?? []).filter((w) => w.local_date >= addDays(date, -6)).length;
  const logWorkout = useLogWorkout(load);

    return (
    <Page title="Fitness" sub="Whoop and training" refreshing={loading} onRefresh={load}>
      {error ? <Err msg={error} /> : null}
      {loading && !rec ? <Loading /> : null}
      <Card title="Readiness" right={z ? <Text style={{ color: z.color, fontWeight: "700" }}>{z.word}</Text> : undefined}>
        <View style={s.stats}>
          <Stat label="Recovery" value={fmt(rec?.value)} unit="%" />
          <Stat label="HRV" value={fmt(last(m[SLUG.hrv])?.value)} unit="ms" />
          <Stat label="Resting HR" value={fmt(last(m[SLUG.rhr])?.value)} unit="bpm" />
        </View>
        <Muted>{rec ? `Whoop, ${rec.date}` : "No Whoop data in the last 30 days."}</Muted>
      </Card>
      <Card title="Strain" right={<Text style={{ color: C.muted }}>7-day avg {fmt(avg((m[SLUG.strain] ?? []).slice(-7)), 1)}</Text>}>
        <Bars points={m[SLUG.strain] ?? []} max={21} />
      </Card>
      <Card title="Training" right={<Text style={{ color: C.muted }}>{fmt(weekCount)} in 7 days</Text>}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
          {KINDS.map((k) => (
            <View key={k} style={{ backgroundColor: KIND_COLOR[k].bg, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, minWidth: 92 }}>
              <Text style={{ color: KIND_COLOR[k].ink, fontSize: 20, fontWeight: "800" }}>{(workouts ?? []).filter((w) => w.kind === k).length}</Text>
              <Text style={{ color: KIND_COLOR[k].ink, fontSize: 12 }} numberOfLines={1}>{KIND_LABEL[k]}</Text>
            </View>
          ))}
        </View>
        <Muted>Last 30 days, synced and logged here.</Muted>
        <View style={{ marginTop: 8 }}>
          {(workouts ?? []).slice(0, 8).map((w) => (
            <WorkoutRow key={w.id} w={w} onPress={() => router.push(`/health/training/${w.id}`)} />
          ))}
          {workouts && !workouts.length ? <Muted>No training in the last 30 days.</Muted> : null}
        </View>
        <Row label="All training" onPress={() => router.push("/health/training")} />
        <Row label="Steps, yesterday" value={fmt((m[SLUG.steps] ?? []).find((p) => p.date === addDays(date, -1))?.value)} />
        <Button label="Log a workout" onPress={logWorkout} />
      </Card>
    </Page>
  );
}
