import { useCallback, useState } from "react";
import { Alert, RefreshControl, ScrollView, Text, View } from "react-native";
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { formatDate } from "@shared/format";
import { byExercise, deleteWorkout, getWorkout, setText, workoutName, type Workout, type WorkoutLine } from "@/lib/training";
import { useToast } from "@/toast";
import { KindChip, workoutMeta } from "@/WorkoutRow";
import { Button, C, Card, Err, Loading, Muted, s } from "@/ui";

// One session: what was planned for each exercise, the sets done, and the
// coach's note. Synced sessions are read-only; a hand-logged one can be removed.
export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const [data, setData] = useState<{ workout: Workout; lines: WorkoutLine[] } | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      setData(await getWorkout(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoaded(true);
    }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const w = data?.workout;
  const groups = data ? byExercise(data.lines) : [];
  const meta = w ? workoutMeta(w) : "";

  const remove = () =>
    Alert.alert("Remove this workout?", "It was logged on the phone, so nothing else has a copy.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteWorkout(id!);
            toast("Workout removed");
            router.back();
          } catch (e) {
            setError(e instanceof Error ? e.message : String(e));
          }
        },
      },
    ]);

  return (
    <ScrollView contentContainerStyle={s.scroll} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
      <Stack.Screen options={{ title: w ? formatDate(w.local_date, { weekday: "short", month: "short", day: "numeric" }) : "Workout", headerBackTitle: "Back" }} />
      {error ? <Err msg={error} /> : null}
      {!loaded ? <Loading /> : null}
      {loaded && !w && !error ? <Muted>This workout is gone.</Muted> : null}
      {w ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
            <KindChip kind={w.kind} />
            {meta ? <Text style={{ color: C.muted, fontSize: 13 }}>{meta}</Text> : null}
          </View>
          <Text style={[s.title, { marginBottom: 4 }]} numberOfLines={2}>{workoutName(w)}</Text>
          <Muted>{w.source === "ppc" ? "Synced" : "Logged on the phone"}</Muted>

          {groups.length ? (
            <Card title="Exercises" style={{ marginTop: 12 }}>
              {groups.map((g) => (
                <View key={g.key} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#eef1f6" }}>
                  <View style={{ flexDirection: "row", gap: 8, alignItems: "baseline" }}>
                    {g.block ? <Text style={{ color: C.muted, fontSize: 13, fontWeight: "700", flexShrink: 0 }}>{g.block}</Text> : null}
                    <Text style={{ color: C.navy, fontSize: 15, fontWeight: "700", flex: 1 }}>{g.name}</Text>
                  </View>
                  {g.planned ? <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>Plan: {g.planned}</Text> : null}
                  {g.sets.length ? (
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                      {g.sets.map((st) => (
                        <View key={st.id} style={{ backgroundColor: "#e8f0fd", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}>
                          <Text style={{ color: C.navy, fontSize: 13, fontWeight: "600" }}>{setText(st)}{st.rpe ? ` · RPE ${st.rpe}` : ""}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ))}
            </Card>
          ) : null}

          {w.coach_note ? (
            <Card title="Coach">
              <Text selectable style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>{w.coach_note}</Text>
            </Card>
          ) : null}
          {w.note ? (
            <Card title="Note">
              <Text selectable style={{ color: C.text, fontSize: 15, lineHeight: 21 }}>{w.note}</Text>
            </Card>
          ) : null}
          {!groups.length && !w.coach_note && !w.note ? <Card><Muted>No exercises or notes for this one.</Muted></Card> : null}

          {w.source === "manual" ? <Button label="Remove" kind="outline" onPress={remove} /> : null}
        </>
      ) : null}
    </ScrollView>
  );
}
