import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { addDays, longDate, today } from "@/lib/dates";
import { getLogRange, signPhotos, type LogRow } from "@/lib/nutrition";
import { Tiles } from "@/MealPhotos";
import { C, Card, Err, fmt, Loading, Muted, s } from "@/ui";

const monday = (d: string) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));

// What I ate this week in photos, newest day first. Same as the website's
// /life/health/nutrition/week.
export default function FoodWeek() {
  const [start, setStart] = useState(monday(today()));
  const [data, setData] = useState<{ start: string; rows: LogRow[]; urls: Map<string, string> } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const rows = await getLogRange(start, addDays(start, 6));
      setData({ start, rows, urls: await signPhotos(rows) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [start]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const now = data?.start === start ? data : null;
  const isThisWeek = start === monday(today());
  const days = now ? [6, 5, 4, 3, 2, 1, 0].map((i) => addDays(start, i)).map((date) => ({ date, rows: now.rows.filter((r) => r.eaten_on === date) })).filter((d) => d.rows.length) : [];
  return (
    <ScrollView contentContainerStyle={s.scroll} refreshControl={<RefreshControl tintColor={C.mint} refreshing={false} onRefresh={load} />}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <Pressable onPress={() => setStart(addDays(start, -7))} hitSlop={10} accessibilityRole="button" accessibilityLabel="Previous week"><Ionicons name="chevron-back" size={24} color={C.blue} /></Pressable>
        <Text style={{ color: C.navy, fontSize: 17, fontWeight: "700" }}>{isThisWeek ? "This week" : `Week of ${longDate(start)}`}</Text>
        <Pressable onPress={() => setStart(addDays(start, 7))} disabled={isThisWeek} hitSlop={10} accessibilityRole="button" accessibilityLabel="Next week"><Ionicons name="chevron-forward" size={24} color={isThisWeek ? C.line : C.blue} /></Pressable>
      </View>
      {error ? <Err msg={error} /> : null}
      {!now && !error ? <Loading /> : null}
      {now && !days.length ? <Muted>Nothing logged this week.</Muted> : null}
      {days.map((d) => (
        <Card key={d.date} title={longDate(d.date)} right={<Text style={{ color: C.muted, fontWeight: "600" }}>{fmt(d.rows.reduce((n, r) => n + r.kcal, 0))} kcal</Text>}>
          <Tiles rows={d.rows} urls={now!.urls} when={longDate(d.date)} />
        </Card>
      ))}
    </ScrollView>
  );
}

export { ScreenError as ErrorBoundary } from "@/ScreenError";
