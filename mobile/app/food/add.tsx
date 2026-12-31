import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useToast } from "@/toast";
import { scale } from "@shared/nutrition-math";
import { today } from "@/lib/dates";
import {
  addManualFood, fmtQty, getAllFoods, getRecent, logFood, MEAL_LABEL, MEALS, mealForHour, saveOffFood, searchLibrary, searchOff, servingLabel,
  perServing, type Food, type Meal, type OffFood,
} from "@/lib/nutrition";
import { Button, C, Card, Err, fmt, Loading, Muted, s, Segmented, Stat } from "@/ui";

type Tab = "recent" | "mine" | "search" | "manual";
const TABS: { value: Tab; label: string }[] = [
  { value: "recent", label: "Recent" },
  { value: "mine", label: "My foods" },
  { value: "search", label: "Search" },
  { value: "manual", label: "New" },
];
type Pick = { kind: "lib"; food: Food } | { kind: "off"; food: OffFood };

// Add food to a meal: Recent (tuned to the meal), My foods (the library, most
// eaten first, scanned foods included), Search (my library, then Open Food
// Facts), or a new food. A scanned barcode arrives here as
// `off` (an Open Food Facts product), `foodId` (already in my library) or
// `barcode` (unknown: opens the manual form with it filled in).
export default function AddFood() {
  const router = useRouter();
  const p = useLocalSearchParams<{ meal?: string; date?: string; off?: string; foodId?: string; barcode?: string }>();
  const [meal, setMeal] = useState<Meal>((MEALS as readonly string[]).includes(p.meal ?? "") ? (p.meal as Meal) : mealForHour(new Date().getHours()));
  const date = p.date ?? today();
  const [tab, setTab] = useState<Tab>(p.barcode ? "manual" : "recent");
  const [recent, setRecent] = useState<Food[] | null>(null);
  const [library, setLibrary] = useState<Food[] | null>(null);
  const [q, setQ] = useState("");
  const [off, setOff] = useState<OffFood[] | null | "loading">(null);
  const [pick, setPick] = useState<Pick | null>(p.off ? { kind: "off", food: JSON.parse(p.off) as OffFood } : null);
  const [servings, setServings] = useState(1);
  const [usual, setUsual] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  useEffect(() => {
    getRecent(meal).then(setRecent).catch((e) => setError(String(e)));
  }, [meal]);
  useEffect(() => {
    getAllFoods()
      .then((all) => {
        setLibrary(all);
        if (p.foodId) {
          const f = all.find((x) => x.id === p.foodId);
          if (f) setPick({ kind: "lib", food: f });
        }
      })
      .catch(() => setLibrary([]));
  }, [p.foodId]);

  const hits = useMemo(() => searchLibrary(library ?? [], q), [library, q]);
  // My foods: most eaten first, then A to Z.
  const mine = useMemo(() => (library ? [...library].sort((a, b) => b.use_count - a.use_count || a.name.localeCompare(b.name)) : null), [library]);
  const scanButton = (
    <Pressable onPress={() => router.replace({ pathname: "/food/scan", params: { meal, date } })} hitSlop={10} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <Ionicons name="barcode-outline" size={22} color={C.blue} />
      <Text style={{ color: C.blue, fontWeight: "600", fontSize: 16 }}>Scan</Text>
    </Pressable>
  );

  const searchOnline = async () => {
    if (!q.trim()) return;
    setOff("loading");
    setOff(await searchOff(q));
  };

  const add = async () => {
    if (!pick) return;
    setBusy(true);
    setError(null);
    try {
      const food = pick.kind === "lib" ? pick.food : await saveOffFood(pick.food);
      await logFood(food, date, meal, servings, usual ? food.habit : null);
      toast(`Added to ${MEAL_LABEL[meal]}`);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const choose = (pk: Pick) => {
    setPick(pk);
    setServings(1);
    setUsual(true);
  };

  const row = (f: Food) => <FoodRow key={f.id} name={f.name} brand={f.brand} detail={servingLabel(f)} kcal={f.kcal} scanned={f.source === "off"} times={f.use_count} onPress={() => choose({ kind: "lib", food: f })} />;
  const list = (foods: Food[] | null, empty: string) => (foods === null ? <Loading /> : foods.length ? foods.map(row) : <Muted>{empty}</Muted>);

  if (pick) {
    const f = pick.food;
    const habit = pick.kind === "lib" ? pick.food.habit : null;
    const sc = scale(perServing({ ...f, habit }, usual ? habit : null), servings);
    const step = (up: boolean) => setServings(up ? (servings >= 1 ? servings + 1 : servings + 0.25) : Math.max(0.25, servings - (servings > 1 ? 1 : 0.25)));
    return (
      <ScrollView contentContainerStyle={s.scroll}>
        <Segmented options={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} value={meal} onChange={setMeal} />
        <Card>
          <Text style={{ color: C.navy, fontSize: 20, fontWeight: "800" }}>{f.name}</Text>
          <Text style={{ color: C.muted, marginTop: 2 }}>
            {[f.brand, `${servingLabel({ serving_qty: f.serving_qty, serving_unit: f.serving_unit })} per serving`, pick.kind === "off" ? "Open Food Facts" : null].filter(Boolean).join(" · ")}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 24, marginTop: 18 }}>
            <Round icon="remove" onPress={() => step(false)} />
            <View style={{ alignItems: "center", minWidth: 80 }}>
              <Text style={{ fontSize: 34, fontWeight: "800", color: C.navy }}>{fmtQty(servings)}</Text>
              <Text style={{ color: C.muted, fontSize: 12 }}>{servings === 1 ? "serving" : "servings"}</Text>
            </View>
            <Round icon="add" onPress={() => step(true)} />
          </View>
          <View style={{ flexDirection: "row", justifyContent: "center", gap: 8, marginTop: 12 }}>
            {[0.5, 1, 1.5, 2].map((v) => <Chip key={v} label={fmtQty(v)} on={servings === v} onPress={() => setServings(v)} />)}
          </View>
          {habit ? (
            <Pressable onPress={() => setUsual(!usual)} accessibilityRole="checkbox" accessibilityState={{ checked: usual }} style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 14 }}>
              <Ionicons name={usual ? "checkbox" : "square-outline"} size={22} color={usual ? C.mint : C.muted} />
              <Text style={{ color: C.text, fontSize: 15, flexShrink: 1 }}>{habit.note}, as you always do</Text>
            </Pressable>
          ) : null}
          <View style={[s.stats, { marginTop: 16, borderTopWidth: 0.5, borderTopColor: C.line, paddingTop: 10 }]}>
            <Stat label="kcal" value={fmt(sc.kcal)} />
            <Stat label="Protein" value={fmt(sc.protein_g)} unit="g" />
            <Stat label="Carbs" value={fmt(sc.carbs_g)} unit="g" />
            <Stat label="Fat" value={fmt(sc.fat_g)} unit="g" />
          </View>
          {error ? <Err msg={error} /> : null}
          <Button label={busy ? "Adding…" : `Add to ${MEAL_LABEL[meal]}`} onPress={add} disabled={busy} />
          <Button label="Back" kind="outline" onPress={() => setPick(null)} />
        </Card>
      </ScrollView>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ headerRight: () => scanButton }} />
      <Segmented options={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} value={meal} onChange={setMeal} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <View style={{ flex: 1 }}><Button label="Describe" kind="outline" onPress={() => router.replace({ pathname: "/food/describe", params: { meal, date } })} /></View>
        <View style={{ flex: 1 }}><Button label="Photo" kind="outline" onPress={() => router.replace({ pathname: "/food/describe", params: { meal, date, camera: "1" } })} /></View>
      </View>
      <Segmented options={TABS} value={tab} onChange={setTab} />
      {error ? <Err msg={error} /> : null}
      {tab === "recent" ? <Card>{list(recent, "Nothing logged yet. Search or scan to start.")}</Card> : null}
      {tab === "mine" ? (
        <Card title="My foods" right={mine ? <Text style={{ color: C.muted }}>{mine.length}</Text> : undefined}>
          <Muted>Every food you scan, search or enter is kept here, the ones you eat most at the top.</Muted>
          {list(mine, "No foods yet. Scan a barcode to start your library.")}
        </Card>
      ) : null}
      {tab === "search" ? (
        <>
          <TextInput style={s.input} placeholder="Search foods (e.g. pho bo)" value={q} onChangeText={(v) => { setQ(v); setOff(null); }} autoFocus returnKeyType="search" onSubmitEditing={searchOnline} />
          <Card style={{ marginTop: 10 }} title="My foods">
            {q.trim() ? (hits.length ? hits.map(row) : <Muted>No match in my foods.</Muted>) : <Muted>Type to search.</Muted>}
          </Card>
          <Card title="Open Food Facts" right={<Pressable onPress={searchOnline} hitSlop={8}><Text style={{ color: C.blue, fontWeight: "700" }}>Search</Text></Pressable>}>
            {off === "loading" ? <Loading /> : off === null ? <Muted>{q.trim() ? "Tap Search to look online." : "Packaged foods, worldwide."}</Muted> : off.length ? off.map((f) => <FoodRow key={f.code} name={f.name} brand={f.brand} detail={`${fmtQty(f.serving_qty)} ${f.serving_unit}`} kcal={f.kcal} onPress={() => choose({ kind: "off", food: f })} />) : <Muted>Nothing found.</Muted>}
          </Card>
        </>
      ) : null}
      {tab === "manual" ? <Manual barcode={p.barcode ?? null} onSaved={(f) => choose({ kind: "lib", food: f })} /> : null}
    </ScrollView>
  );
}

function Manual({ barcode, onSaved }: { barcode: string | null; onSaved: (f: Food) => void }) {
  const [v, setV] = useState({ name: "", serving_qty: "1", serving_unit: "serving", kcal: "", protein_g: "", carbs_g: "", fat_g: "" });
  const [error, setError] = useState<string | null>(null);
  const num = (x: string) => Number(x.replace(",", ".")) || 0;
  const save = async () => {
    if (!v.name.trim() || !v.kcal) return setError("Name and calories are needed.");
    try {
      onSaved(await addManualFood({ name: v.name.trim(), serving_qty: num(v.serving_qty) || 1, serving_unit: v.serving_unit.trim() || "serving", kcal: num(v.kcal), protein_g: num(v.protein_g), carbs_g: num(v.carbs_g), fat_g: num(v.fat_g), barcode }));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const field = (k: keyof typeof v, label: string, numeric = true) => (
    <View style={{ flex: 1 }}>
      <Text style={{ color: C.muted, fontSize: 12, marginBottom: 4 }}>{label}</Text>
      <TextInput style={s.input} value={v[k]} onChangeText={(x) => setV({ ...v, [k]: x })} keyboardType={numeric ? "decimal-pad" : "default"} />
    </View>
  );
  return (
    <Card title="New food">
      {barcode ? <Muted>Barcode {barcode} isn't in my foods or on Open Food Facts. Enter it once from the label; the next scan finds it.</Muted> : null}
      <View style={{ gap: 10, marginTop: 8 }}>
        {field("name", "Name", false)}
        <View style={{ flexDirection: "row", gap: 10 }}>{field("serving_qty", "Serving size")}{field("serving_unit", "Unit (g, cup, bowl)", false)}</View>
        <View style={{ flexDirection: "row", gap: 10 }}>{field("kcal", "Calories")}{field("protein_g", "Protein (g)")}</View>
        <View style={{ flexDirection: "row", gap: 10 }}>{field("carbs_g", "Carbs (g)")}{field("fat_g", "Fat (g)")}</View>
      </View>
      {error ? <Err msg={error} /> : null}
      <Button label="Save" onPress={save} />
    </Card>
  );
}

function Round({ icon, onPress }: { icon: "add" | "remove"; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={({ pressed }) => [{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.blueSoft, alignItems: "center", justifyContent: "center" }, pressed && { opacity: 0.5 }]}>
      <Ionicons name={icon} size={26} color={C.blue} />
    </Pressable>
  );
}

function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ borderWidth: 1.5, borderColor: C.blue, backgroundColor: on ? C.blue : "transparent", borderRadius: 999, paddingVertical: 6, paddingHorizontal: 14 }}>
      <Text style={{ color: on ? "#fff" : C.blue, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

function FoodRow({ name, brand, detail, kcal, scanned, times, onPress }: { name: string; brand: string | null; detail: string; kcal: number; scanned?: boolean; times?: number; onPress: () => void }) {
  const meta = [brand, detail, times ? `eaten ${times}×` : null].filter(Boolean).join(" · ");
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: C.line }, pressed && { opacity: 0.5 }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontSize: 15, fontWeight: "600" }} numberOfLines={2}>{name}</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 }}>
          {scanned ? <Ionicons name="barcode-outline" size={13} color={C.muted} /> : null}
          <Text style={{ color: C.muted, fontSize: 13, flex: 1 }} numberOfLines={1}>{meta}</Text>
        </View>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <Text style={{ color: C.navy, fontWeight: "700", fontSize: 15, fontVariant: ["tabular-nums"] }}>{fmt(kcal)}</Text>
        <Text style={{ color: C.muted, fontSize: 11 }}>kcal</Text>
      </View>
    </Pressable>
  );
}

export { ScreenError as ErrorBoundary } from "@/ScreenError";
