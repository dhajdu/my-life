import { useCallback, useMemo, useState } from "react";
import { SectionList, Text, View } from "react-native";
import { Stack, useFocusEffect, useRouter } from "expo-router";
import { formatDate } from "@shared/format";
import { addDays, today } from "@/lib/dates";
import { getWorkouts, type Workout } from "@/lib/training";
import { useLogWorkout, WorkoutRow } from "@/WorkoutRow";
import { Button, C, Err, Loading, Muted, s } from "@/ui";

const mondayOf = (d: string) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));

// Training, as /life/health/training: the last year of sessions and sports,
// by week, newest first. Tap one for its exercises and sets.
export default function Training() {
  const router = useRouter();
  const [workouts, setWorkouts] = useState<Workout[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setWorkouts(await getWorkouts(addDays(today(), -365)));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const logWorkout = useLogWorkout(load);

  const sections = useMemo(() => {
    const weeks = new Map<string, Workout[]>();
    for (const w of workouts ?? []) {
      const k = mondayOf(w.local_date);
      if (!weeks.has(k)) weeks.set(k, []);
      weeks.get(k)!.push(w);
    }
    return [...weeks].map(([monday, data]) => ({ monday, data }));
  }, [workouts]);

  return (
    <>
      <Stack.Screen options={{ title: "Training", headerBackTitle: "Back" }} />
      <SectionList
        sections={sections}
        keyExtractor={(w) => w.id}
        contentContainerStyle={s.scroll}
        refreshing={loading && !!workouts}
        onRefresh={load}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={
          <View>
            <Text style={s.sub}>Gym, tennis and pickleball</Text>
            <Text style={[s.title, { marginBottom: 8 }]}>Training</Text>
            <Button label="Log a workout" onPress={logWorkout} />
            {error ? <Err msg={error} /> : null}
            {loading && !workouts ? <Loading /> : null}
            {workouts && !workouts.length ? <Muted>No training in the last year.</Muted> : null}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={{ color: C.muted, fontSize: 13, fontWeight: "700", marginTop: 16, marginBottom: 2 }}>
            Week of {formatDate(section.monday, { month: "short", day: "numeric" })} · {section.data.length}
          </Text>
        )}
        renderItem={({ item }) => <WorkoutRow w={item} onPress={() => router.push(`/health/training/${item.id}`)} />}
      />
    </>
  );
}
