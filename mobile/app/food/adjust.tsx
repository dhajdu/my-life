import { useState } from "react";
import { Keyboard, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { FoodChanges, type Kept } from "@/FoodChanges";
import { today } from "@/lib/dates";
import { applyChanges, applyDelta, fmtQty, logGuesses, MEAL_LABEL, MEALS, mealForHour, readFood, type Guess, type Meal } from "@/lib/nutrition";
import { useToast } from "@/toast";
import { Button, C, Card, Err, fmt, Loading, Muted, s } from "@/ui";

const CHIPS = ["Half the rice", "No rice", "Ate half of it"];

// Say in plain words what was different about a logged meal, or about one food
// in it (`only`), check the new numbers, then save. Same as Adjust on the
// website (docs/plans/adjust-food-with-ai.html).
export default function Adjust() {
  const router = useRouter();
  const toast = useToast();
  const p = useLocalSearchParams<{ meal?: string; date?: string; only?: string; name?: string }>();
  const meal: Meal = (MEALS as readonly string[]).includes(p.meal ?? "") ? (p.meal as Meal) : mealForHour(new Date().getHours());
  const date = p.date || today();
  const [text, setText] = useState("");
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changes, setChanges] = useState<Kept[] | null>(null);
  const [extra, setExtra] = useState<Guess[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = async () => {
    if (!text.trim() || reading) return;
    Keyboard.dismiss();
    setReading(true);
    setError(null);
    setChanges(null);
    try {
      const r = await readFood({ description: text.trim(), meal, date, adjust: true, ...(p.only ? { only: p.only } : {}) });
      setChanges((r.changes ?? []).map((c) => ({ ...c, on: true, repeat: false })));
      setExtra(r.items);
      setNote(r.note);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setReading(false);
    }
  };

  const keep = changes?.filter((c) => c.on) ?? [];
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      if (keep.length) await applyChanges(keep);
      setChanges([]);
      if (extra.length) await logGuesses(extra.map((i) => ({ ...i, per: { kcal: i.kcal / i.servings, protein_g: i.protein_g / i.servings, carbs_g: i.carbs_g / i.servings, fat_g: i.fat_g / i.servings } })), date, meal);
      toast(`${MEAL_LABEL[meal]} updated`);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Stack.Screen options={{ title: `Adjust ${MEAL_LABEL[meal]}` }} />
      <Card title={p.name || undefined}>
        <Text style={{ color: C.muted, fontSize: 14, marginBottom: 8 }}>What was different?</Text>
        <TextInput style={s.input} value={text} onChangeText={setText} maxLength={500} autoFocus placeholder="I only ate half the rice" placeholderTextColor={C.muted} returnKeyType="go" onSubmitEditing={read} accessibilityLabel="What was different?" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {CHIPS.map((c) => (
            <Pressable key={c} onPress={() => setText(c)} accessibilityRole="button" style={{ borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 13 }}>
              <Text style={{ color: C.text, fontSize: 14 }}>{c}</Text>
            </Pressable>
          ))}
        </View>
        <Button label={reading ? "Reading…" : "Work it out"} onPress={read} disabled={reading || saving || !text.trim()} />
      </Card>
      {reading ? <Loading /> : null}
      {error ? <Err msg={error} /> : null}
      {changes && !changes.length && !extra.length && !saving ? <Muted>{note ?? "Nothing to change."}</Muted> : null}
      {changes?.length || extra.length ? (
        <Card title="Check and save">
          <FoodChanges changes={changes ?? []} onChange={(k, x) => setChanges((xs) => xs && xs.map((c, j) => (j === k ? { ...c, ...x } : c)))} />
          {extra.map((i, k) => (
            <View key={`${i.name}-${k}`} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: C.line }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontSize: 15, fontWeight: "600" }}>Add {i.name}</Text>
                <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>{[i.servings === 1 ? i.portion : `${fmtQty(i.servings)} servings`, i.adjust?.note].filter(Boolean).join(" · ")}</Text>
              </View>
              <Text style={{ color: C.navy, fontWeight: "700" }}>{fmt(i.adjust ? applyDelta(i, i.adjust.delta, i.servings).kcal : i.kcal)} kcal</Text>
              <Pressable onPress={() => setExtra((xs) => xs.filter((_, j) => j !== k))} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Don't add ${i.name}`}><Text style={{ color: C.blue, fontWeight: "700" }}>Skip</Text></Pressable>
            </View>
          ))}
          {note ? <Muted>{note}</Muted> : null}
          <Button label={saving ? "Saving…" : "Save"} onPress={save} disabled={saving || reading || (!keep.length && !extra.length)} />
        </Card>
      ) : null}
    </ScrollView>
  );
}

export { ScreenError as ErrorBoundary } from "@/ScreenError";
