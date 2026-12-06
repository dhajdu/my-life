import { useCallback, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { addDays, longDate, today } from "@/lib/dates";
import { deleteLog, fmtQty, getDay, MEAL_LABEL, MEALS, mealForHour, type Day, type LogRow } from "@/lib/nutrition";
import { Bar, Button, C, Card, Err, fmt, Loading, Muted, Screen } from "@/ui";

// The day's food: calories left against the target, macros, and the log by meal.
// Same data as /life/health/nutrition.
export default function Food() {
  const router = useRouter();
  const [date, setDate] = useState(today());
  const [day, setDay] = useState<Day | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setDay(await getDay(date));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [date]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const remove = (r: LogRow) =>
    Alert.alert("Remove from the log?", `${r.name}, ${fmt(r.kcal)} kcal`, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: async () => { try { await deleteLog(r.id); load(); } catch (e) { setError(String(e)); } } },
    ]);

  const t = day?.target;
  const tot = day?.totals;
  const isToday = date === today();
  const nav = (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <Pressable onPress={() => setDate(addDays(date, -1))} hitSlop={10}><Ionicons name="chevron-back" size={24} color={C.blue} /></Pressable>
      <Pressable onPress={() => setDate(addDays(date, 1))} disabled={isToday} hitSlop={10}><Ionicons name="chevron-forward" size={24} color={isToday ? C.line : C.blue} /></Pressable>
    </View>
  );

  return (
    <Screen title="Food" sub={isToday ? `Today · ${longDate(date)}` : longDate(date)} right={nav} refreshing={loading} onRefresh={load}>
      {error ? <Err msg={error} /> : null}
      {loading && !day ? <Loading /> : null}
      {tot ? (
        <Card>
          <View style={{ alignItems: "center", marginTop: 4, marginBottom: 10 }}>
            <Text style={{ color: t?.kcal && tot.kcal > t.kcal ? C.magenta : C.navy, fontSize: 44, fontWeight: "800", fontVariant: ["tabular-nums"] }}>{t?.kcal ? fmt(Math.abs(t.kcal - tot.kcal)) : fmt(tot.kcal)}</Text>
            <Text style={{ color: C.muted, fontWeight: "600" }}>{t?.kcal ? (tot.kcal > t.kcal ? "kcal over" : "kcal left") : "kcal eaten"}</Text>
            {t?.kcal ? <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>{fmt(tot.kcal)} eaten of {fmt(t.kcal)}</Text> : <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>No target set yet</Text>}
          </View>
          <Macro label="Protein" v={tot.protein_g} max={t?.protein_g ?? null} color={C.mintInk} />
          <Macro label="Carbs" v={tot.carbs_g} max={t?.carbs_g ?? null} color={C.blue} />
          <Macro label="Fat" v={tot.fat_g} max={t?.fat_g ?? null} color={C.magenta} />
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
            <View style={{ flex: 1 }}><Button label="+ Add" onPress={() => router.push({ pathname: "/food/add", params: { meal: mealForHour(new Date().getHours()), date } })} /></View>
            <View style={{ flex: 1 }}><Button label="Barcode" kind="outline" onPress={() => router.push({ pathname: "/food/scan", params: { meal: mealForHour(new Date().getHours()), date } })} /></View>
          </View>
        </Card>
      ) : null}
      {day
        ? MEALS.map((meal) => {
            const rows = day.byMeal[meal];
            const kcal = rows.reduce((n, r) => n + r.kcal, 0);
            return (
              <Card key={meal} title={MEAL_LABEL[meal]} right={<Text style={{ color: C.muted, fontWeight: "600" }}>{rows.length ? `${fmt(kcal)} kcal` : ""}</Text>}>
                {rows.map((r) => (
                  <Pressable key={r.id} onLongPress={() => remove(r)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: C.line }}>
                    <Text style={{ color: C.text, flex: 1, fontSize: 15 }} numberOfLines={2}>{r.name}{r.servings !== 1 ? <Text style={{ color: C.muted }}>{` × ${fmtQty(r.servings)}`}</Text> : null}</Text>
                    <Text style={{ color: C.navy, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{fmt(r.kcal)}</Text>
                  </Pressable>
                ))}
                <Pressable onPress={() => router.push({ pathname: "/food/add", params: { meal, date } })} hitSlop={6} style={{ paddingTop: 10 }}>
                  <Text style={{ color: C.blue, fontWeight: "700" }}>+ {MEAL_LABEL[meal]}</Text>
                </Pressable>
              </Card>
            );
          })
        : null}
      {day ? <Muted>Long-press a row to remove it.</Muted> : null}
    </Screen>
  );
}

function Macro({ label, v, max, color }: { label: string; v: number; max: number | null; color: string }) {
  return (
    <View style={{ marginVertical: 5 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
        <Text style={{ color: C.text, fontWeight: "600", fontSize: 14 }}>{label}</Text>
        <Text style={{ color: C.muted, fontSize: 13, fontVariant: ["tabular-nums"] }}>{fmt(v)}{max ? ` / ${fmt(max)}` : ""} g</Text>
      </View>
      <View style={{ flexDirection: "row" }}><Bar value={v} max={max ?? Math.max(v, 1)} color={color} /></View>
    </View>
  );
}
