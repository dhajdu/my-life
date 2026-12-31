import { useCallback, useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { addDays, longDate, today } from "@/lib/dates";
import { deleteLog, deleteLogs, fmtQty, getDay, MACRO_PRESETS, macroStatus, MEAL_LABEL, MEALS, mealForHour, presetOf, setMacroPreset, signPhotos, stopHabit, undoAdjustment, type Day, type LogRow, type MacroKey, type MacroPreset, type Meal } from "@/lib/nutrition";
import { Bar, Button, C, Card, Err, fmt, Loading, Muted, Screen, Segmented } from "@/ui";
import { ItemMacros } from "@/ItemMacros";
import { Banner, shotsOf, Thumb } from "@/MealPhotos";
import { useToast } from "@/toast";
import { CountUp, N, Ring } from "@/neon";

// The day's food: calories left against the target, macros, and the log by meal.
// Same data as /life/health/nutrition.
export default function Food() {
  const router = useRouter();
  const toast = useToast();
  const [date, setDate] = useState(today());
  const [day, setDay] = useState<Day | null>(null);
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const d = await getDay(date);
      setUrls(await signPhotos(d.rows));
      setDay(d);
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

  const adjust = (meal: Meal, r?: LogRow) => router.push({ pathname: "/food/adjust", params: { meal, date, ...(r ? { only: r.id, name: r.name } : {}) } });
  const run = async (work: () => Promise<void>, done: string) => {
    try {
      await work();
      toast(done);
      load();
    } catch (e) {
      toast({ text: e instanceof Error ? e.message : String(e), tone: "error" });
    }
  };

  const clear = (meal: Meal, rows: LogRow[]) =>
    Alert.alert(`Clear ${MEAL_LABEL[meal]}?`, `Removes all ${rows.length} food${rows.length === 1 ? "" : "s"}, ${fmt(rows.reduce((n, r) => n + r.kcal, 0))} kcal.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Clear", style: "destructive", onPress: async () => { try { await deleteLogs(rows.map((r) => r.id)); load(); } catch (e) { setError(String(e)); } } },
    ]);

  const pickSplit = async (p: MacroPreset | "custom") => {
    if (p === "custom" || !day?.target) return;
    try {
      await setMacroPreset(today(), day.target, p);
      toast({ text: `${MACRO_PRESETS.find((x) => x.key === p)!.label} from today`, icon: "checkmark-circle" });
      load();
    } catch (e) {
      toast({ text: e instanceof Error ? e.message : String(e), tone: "error" });
    }
  };

  const t = day?.target;
  const tot = day?.totals;
  const budget = day?.budget.kcal ?? null;
  const earned = day?.budget.earned ?? null;
  const over = !!budget && !!tot && tot.kcal > budget;
  const isToday = date === today();
  const nav = (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <Pressable onPress={() => router.push("/food/week")} hitSlop={10} accessibilityRole="button" accessibilityLabel="What you ate this week"><Ionicons name="images-outline" size={24} color={C.blue} /></Pressable>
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
            <Ring value={budget ? tot.kcal / budget : 0} size={190} width={16} color={over ? N.magenta : N.yellow}>
              <CountUp to={budget ? Math.abs(budget - tot.kcal) : tot.kcal} style={{ color: over ? C.magenta : C.navy, fontSize: 44, fontWeight: "800", fontVariant: ["tabular-nums"] }} />
              <Text style={{ color: C.muted, fontWeight: "600" }}>{budget ? (over ? "kcal over" : "kcal left") : "kcal eaten"}</Text>
            </Ring>
            {budget ? (
              <Text style={{ color: C.muted, fontSize: 13, marginTop: 10, textAlign: "center" }}>
                {fmt(tot.kcal)} eaten of {fmt(budget)}
                {earned ? ` · ${fmt(t?.kcal)} target + ${fmt(earned)} from workouts` : ""}
              </Text>
            ) : (
              <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>No target set yet</Text>
            )}
          </View>
          <Macro k="protein_g" label="Protein" v={tot.protein_g} max={t?.protein_g ?? null} color={C.blue} />
          <Macro k="carbs_g" label="Carbs" v={tot.carbs_g} max={t?.carbs_g ?? null} color={N.yellow} />
          <Macro k="fat_g" label="Fat" v={tot.fat_g} max={t?.fat_g ?? null} color={N.violet} />
          {t?.kcal && isToday ? (
            <View style={{ marginTop: 8 }}>
              <Segmented<MacroPreset | "custom">
                options={MACRO_PRESETS.map((p) => ({ value: p.key, label: p.label }))}
                value={presetOf(t) ?? "custom"}
                onChange={pickSplit}
              />
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
            <View style={{ flex: 1 }}><Button label="Describe" onPress={() => router.push({ pathname: "/food/describe", params: { meal: mealForHour(new Date().getHours()), date } })} /></View>
            <View style={{ flex: 1 }}><Button label="Photo" onPress={() => router.push({ pathname: "/food/describe", params: { meal: mealForHour(new Date().getHours()), date, camera: "1" } })} /></View>
          </View>
          <View style={{ flexDirection: "row", gap: 8, marginTop: 6 }}>
            <View style={{ flex: 1 }}><Button label="+ Add" kind="outline" onPress={() => router.push({ pathname: "/food/add", params: { meal: mealForHour(new Date().getHours()), date } })} /></View>
            <View style={{ flex: 1 }}><Button label="Barcode" kind="outline" onPress={() => router.push({ pathname: "/food/scan", params: { meal: mealForHour(new Date().getHours()), date } })} /></View>
          </View>
        </Card>
      ) : null}
      {day
        ? MEALS.map((meal) => {
            const rows = day.byMeal[meal];
            const kcal = rows.reduce((n, r) => n + r.kcal, 0);
            const shots = shotsOf(rows, urls);
            return (
              <Card key={meal} title={shots.length ? undefined : MEAL_LABEL[meal]} right={<Text style={{ color: C.muted, fontWeight: "600" }}>{rows.length ? `${fmt(kcal)} kcal` : ""}</Text>}>
                {shots.length ? <Banner shots={shots} label={MEAL_LABEL[meal]} kcal={kcal} /> : null}
                {rows.map((r) => (
                  <View key={r.id} style={{ borderBottomWidth: 0.5, borderBottomColor: C.line }}>
                    <Pressable onPress={() => setOpen(open === r.id ? null : r.id)} onLongPress={() => remove(r)} accessibilityRole="button" accessibilityState={{ expanded: open === r.id }} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}>
                      <Thumb row={r} urls={urls} />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: C.text, fontSize: 15 }} numberOfLines={2}>{r.name}{r.servings !== 1 ? <Text style={{ color: C.muted }}>{` × ${fmtQty(r.servings)}`}</Text> : null}</Text>
                        {r.adjustment ? <Text style={{ color: C.muted, fontSize: 13, marginTop: 1 }}>{r.adjustment.note}</Text> : null}
                      </View>
                      <Text style={{ color: C.navy, fontWeight: "600", fontVariant: ["tabular-nums"] }}>{fmt(r.kcal)}</Text>
                      <Ionicons name={open === r.id ? "chevron-up" : "chevron-down"} size={16} color={C.muted} />
                    </Pressable>
                    {open === r.id ? (
                      <>
                        <ItemMacros m={r} name={r.name} onRemove={() => remove(r)} />
                        <View style={{ flexDirection: "row", gap: 20, paddingBottom: 12 }}>
                          <Link label="Adjust" of={r.name} onPress={() => adjust(meal, r)} />
                          {r.adjustment ? <Link label="Undo adjustment" of={r.name} onPress={() => run(() => undoAdjustment(r), "Back to the full portion")} /> : null}
                        </View>
                        {r.habit && r.food_id ? (
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingBottom: 12 }}>
                            <Text style={{ color: C.muted, fontSize: 13, flex: 1 }}>Every time you log this: {r.habit.note}</Text>
                            <Link label="Stop" of={`changing ${r.name} every time`} onPress={() => run(() => stopHabit(r.food_id!), "Stopped")} />
                          </View>
                        ) : null}
                      </>
                    ) : null}
                  </View>
                ))}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 20, paddingTop: 10 }}>
                  <Pressable onPress={() => router.push({ pathname: "/food/add", params: { meal, date } })} hitSlop={6}>
                    <Text style={{ color: C.blue, fontWeight: "700" }}>+ {MEAL_LABEL[meal]}</Text>
                  </Pressable>
                  {rows.length ? <Link label="Adjust" of={MEAL_LABEL[meal]} onPress={() => adjust(meal)} /> : null}
                  {rows.length ? (
                    <Pressable style={{ marginLeft: "auto" }} onPress={() => clear(meal, rows)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Clear ${MEAL_LABEL[meal]}`}>
                      <Text style={{ color: C.muted, fontWeight: "600" }}>Clear</Text>
                    </Pressable>
                  ) : null}
                </View>
              </Card>
            );
          })
        : null}
      {day ? <Muted>Tap a food to see its macros, adjust it or remove it.</Muted> : null}
    </Screen>
  );
}

function Link({ label, of, onPress }: { label: string; of: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={`${label}: ${of}`}>
      <Text style={{ color: C.blue, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

// A macro against its goal: protein glows mint with a tick once reached,
// carbs and fat turn magenta past theirs.
function Macro({ k, label, v, max, color }: { k: MacroKey; label: string; v: number; max: number | null; color: string }) {
  const status = macroStatus(k, v, max);
  const tone = status === "met" ? N.mint : status === "over" ? N.magenta : color;
  const note = status === "met" ? " ✓" : status === "over" ? ` · ${fmt(v - max!)} over` : max ? ` · ${Math.round((v / max) * 100)}%` : "";
  return (
    <View style={{ marginVertical: 5 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 4 }}>
        <Text style={{ color: C.text, fontWeight: "600", fontSize: 14 }}>{label}</Text>
        <Text style={{ color: status === "met" ? N.mint : status === "over" ? C.magenta : C.muted, fontSize: 13, fontVariant: ["tabular-nums"] }}>{fmt(v)}{max ? ` / ${fmt(max)}` : ""} g{note}</Text>
      </View>
      <View style={{ flexDirection: "row" }}><Bar value={k === "protein_g" && max ? Math.min(v, max) : v} max={max ?? Math.max(v, 1)} color={tone} /></View>
    </View>
  );
}

export { ScreenError as ErrorBoundary } from "@/ScreenError";
