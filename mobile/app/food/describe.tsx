import { useRef, useState } from "react";
import { Image, Keyboard, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { today } from "@/lib/dates";
import { applyChanges, applyDelta, fmtQty, logGuesses, MEAL_LABEL, MEALS, mealForHour, readFood, type Guess, type FoodChange, type Macros, type Meal } from "@/lib/nutrition";
import { FoodChanges, type Kept } from "@/FoodChanges";
import { ItemMacros } from "@/ItemMacros";
import { useToast } from "@/toast";
import { Button, C, Card, Err, fmt, Loading, Muted, s, Segmented } from "@/ui";

type Item = Guess & { on: boolean; open: boolean; per: Macros };
// A guess ready to edit: `per` is one full serving, before any adjustment.
const editable = (i: Guess): Item => ({ ...i, on: true, open: false, per: { kcal: i.kcal / i.servings, protein_g: i.protein_g / i.servings, carbs_g: i.carbs_g / i.servings, fat_g: i.fat_g / i.servings } });
const full = (i: Item): Macros => ({ kcal: i.per.kcal * i.servings, protein_g: i.per.protein_g * i.servings, carbs_g: i.per.carbs_g * i.servings, fat_g: i.per.fat_g * i.servings });
const macros = (i: Item): Macros => (i.adjust ? applyDelta(full(i), i.adjust.delta, i.servings) : full(i));
// Claude's change to a guess: untick it, change its servings, or take off part.
function applyChange(x: Item, c: FoodChange): Item {
  if (c.servings === 0) return { ...x, on: false };
  if (c.servings !== c.from.servings) return { ...x, servings: c.servings };
  const d = (k: keyof Macros) => c[k] / x.servings - x.per[k];
  return { ...x, adjust: { note: c.note, delta: { kcal: d("kcal"), protein_g: d("protein_g"), carbs_g: d("carbs_g"), fat_g: d("fat_g") } } };
}
type Photo = { uri: string; base64: string };
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Describe what I ate, photograph it or choose photos; Claude lists the foods with portions,
// and I untick or adjust before anything is logged. Typing about food already
// logged for the meal ("I only ate half the rice") proposes changes to it instead.
// "Anything different?" fixes the guesses the same way before they're added. Same as the website's
// /life/health/nutrition/photo. `camera=1` opens straight on the camera.
export default function Describe() {
  const router = useRouter();
  const toast = useToast();
  const p = useLocalSearchParams<{ meal?: string; date?: string; camera?: string }>();
  const [meal, setMeal] = useState<Meal>((MEALS as readonly string[]).includes(p.meal ?? "") ? (p.meal as Meal) : mealForHour(new Date().getHours()));
  const date = p.date || today();
  const [camera, setCamera] = useState(p.camera === "1");
  const [perm, ask] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [shooting, setShooting] = useState(false);
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<Item[] | null>(null);
  const [changes, setChanges] = useState<Kept[]>([]);
  const [fix, setFix] = useState("");
  const [fixing, setFixing] = useState(false);
  const [fixNote, setFixNote] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = async (input: { description: string; meal: Meal; date: string } | { photos: string[] }) => {
    Keyboard.dismiss();
    setReading(true);
    setError(null);
    setItems(null);
    setChanges([]);
    try {
      const r = await readFood(input);
      setItems(r.items.map(editable));
      setFix("");
      setFixNote(null);
      setChanges((r.changes ?? []).map((c) => ({ ...c, on: true, repeat: false })));
      setNote(r.note);
    } catch (e) {
      setError(errText(e));
    } finally {
      setReading(false);
    }
  };

  const shoot = async () => {
    if (shooting) return;
    setShooting(true);
    setError(null);
    try {
      const shot = await cam.current?.takePictureAsync({ base64: true, quality: 0.6 });
      if (!shot?.base64) throw new Error("The photo didn't save. Try again.");
      setPhotos([{ uri: shot.uri, base64: shot.base64 }]);
      setText("");
      setCamera(false);
      read({ photos: [shot.base64] });
    } catch (e) {
      setError(errText(e));
      setCamera(false);
    } finally {
      setShooting(false);
    }
  };

  // The iPhone's own picker: no permission needed. Shrunk and saved as JPEG,
  // since library photos can be huge or HEIC, and up to 10 go in one upload.
  const choose = async () => {
    if (shooting) return;
    setShooting(true);
    setError(null);
    try {
      const picked = await launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: 10, orderedSelection: true });
      if (!picked.assets?.length) return;
      setCamera(false);
      setReading(true);
      setItems(null);
      setText("");
      const max = picked.assets.length > 1 ? 1280 : 1920;
      const chosen: Photo[] = [];
      for (const a of picked.assets) {
        const edit = ImageManipulator.manipulate(a.uri);
        if (Math.max(a.width, a.height) > max) edit.resize(a.width >= a.height ? { width: max } : { height: max });
        const jpg = await (await edit.renderAsync()).saveAsync({ base64: true, compress: 0.6, format: SaveFormat.JPEG });
        if (!jpg.base64) throw new Error("One of those photos didn't open. Try again.");
        chosen.push({ uri: jpg.uri, base64: jpg.base64 });
      }
      setPhotos(chosen);
      read({ photos: chosen.map((x) => x.base64) });
    } catch (e) {
      setError(errText(e));
      setCamera(false);
      setReading(false);
    } finally {
      setShooting(false);
    }
  };

  const change = (k: number, x: Partial<Item>) => setItems((xs) => xs && xs.map((i, j) => (j === k ? { ...i, ...x } : i)));
  const on = items?.filter((i) => i.on) ?? [];
  const total = on.reduce((t, i) => t + macros(i).kcal, 0);
  const keep = changes.filter((c) => c.on);

  // Changes only the guesses I mention; the photo isn't read again.
  const adjust = async () => {
    if (!items || !fix.trim() || fixing) return;
    Keyboard.dismiss();
    setFixing(true);
    setFixNote(null);
    setError(null);
    try {
      const guesses = items.flatMap((i, k) => (i.on ? [{ id: `g${k}`, name: i.name, servings: i.servings, ...macros(i), already: i.adjust?.note ?? null }] : []));
      const r = await readFood({ description: fix.trim(), adjust: true, guesses });
      const by = new Map((r.changes ?? []).map((c) => [c.log_id, c]));
      setItems((xs) => xs && [...xs.map((x, k) => { const c = by.get(`g${k}`); return c ? applyChange(x, c) : x; }), ...r.items.map(editable)]);
      if (by.size || r.items.length) setFix("");
      setFixNote(r.note ?? (by.size || r.items.length ? null : "Nothing to change."));
    } catch (e) {
      setError(errText(e));
    } finally {
      setFixing(false);
    }
  };

  const add = async () => {
    setSaving(true);
    setError(null);
    try {
      if (keep.length) await applyChanges(keep);
      if (on.length) await logGuesses(on, date, meal);
      toast(on.length ? `Added to ${MEAL_LABEL[meal]}` : `${MEAL_LABEL[meal]} updated`);
      router.back();
    } catch (e) {
      setError(errText(e));
      setSaving(false);
    }
  };

  if (camera) {
    if (!perm) return <View style={s.safe} />;
    if (!perm.granted)
      return (
        <View style={[s.safe, s.scroll]}>
          <Muted>{perm.canAskAgain ? "Photograph a meal and Claude works out what's in it." : "The camera is off for My Life. Turn it on in iPhone Settings, or describe the meal instead."}</Muted>
          {perm.canAskAgain ? <Button label="Continue" onPress={ask} /> : null}
          <Button label="Choose from library" kind="outline" onPress={choose} disabled={shooting} />
          <Button label="Describe it instead" kind="outline" onPress={() => setCamera(false)} />
        </View>
      );
    return (
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        {/* 1080p is plenty for Claude and keeps the upload small. */}
        <CameraView ref={cam} style={{ flex: 1 }} facing="back" pictureSize="1920x1080" onCameraReady={() => setReady(true)} onMountError={(e) => { setError(e.message); setCamera(false); }} />
        <View style={{ padding: 16, paddingBottom: 34, backgroundColor: C.deep, flexDirection: "row", alignItems: "center" }}>
          <Pressable onPress={() => setCamera(false)} hitSlop={10} style={{ flex: 1 }}>
            <Text style={{ color: C.blue, fontWeight: "600", fontSize: 16 }}>Describe</Text>
          </Pressable>
          <Pressable onPress={shoot} disabled={!ready || shooting} accessibilityRole="button" accessibilityLabel="Take the photo" style={{ width: 72, height: 72, borderRadius: 36, borderWidth: 5, borderColor: C.mint, backgroundColor: "#fff", opacity: !ready || shooting ? 0.4 : 1 }} />
          <Pressable onPress={choose} disabled={shooting} hitSlop={10} accessibilityRole="button" accessibilityLabel="Choose a photo from the library" style={{ flex: 1, alignItems: "flex-end" }}>
            <Text style={{ color: C.blue, fontWeight: "600", fontSize: 16 }}>Library</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Segmented options={MEALS.map((m) => ({ value: m, label: MEAL_LABEL[m] }))} value={meal} onChange={setMeal} />
      <Card title="What did you eat?">
        {photos.length === 1 ? <Image source={{ uri: photos[0].uri }} style={{ width: "100%", height: 200, borderRadius: 12, marginBottom: 10 }} resizeMode="cover" accessibilityLabel="The meal photo" /> : null}
        {photos.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }} contentContainerStyle={{ gap: 8 }}>
            {photos.map((x, k) => <Image key={x.uri} source={{ uri: x.uri }} style={{ width: 130, height: 130, borderRadius: 12 }} resizeMode="cover" accessibilityLabel={`Meal photo ${k + 1} of ${photos.length}`} />)}
          </ScrollView>
        ) : null}
        <TextInput
          style={[s.input, { minHeight: 96, textAlignVertical: "top" }]}
          multiline
          maxLength={2000}
          value={text}
          onChangeText={setText}
          placeholder="Half a sandwich on white bread, 3 slices of salami, 1 slice of cheese, a little mayo"
          placeholderTextColor={C.muted}
        />
        {text.trim() ? (
          <Button label={reading ? "Reading…" : "Work it out"} onPress={() => { setPhotos([]); read({ description: text.trim(), meal, date }); }} disabled={reading || saving} />
        ) : photos.length && error && !items ? (
          <Button label={photos.length > 1 ? "Read the photos again" : "Read the photo again"} onPress={() => read({ photos: photos.map((x) => x.base64) })} disabled={reading} />
        ) : null}
        <Button label={photos.length ? "Take a new photo" : "Take a photo"} kind="outline" onPress={() => { setReady(false); setCamera(true); }} disabled={reading || saving} />
        <Button label="Choose photos (up to 10)" kind="outline" onPress={choose} disabled={reading || saving || shooting} />
      </Card>
      {reading ? <Loading /> : null}
      {error ? <Err msg={error} /> : null}
      {items && !items.length && !changes.length ? <Muted>{note ?? "Nothing to add."}</Muted> : null}
      {changes.length ? (
        <Card title={`Changes to ${MEAL_LABEL[meal]}`}>
          <FoodChanges changes={changes} onChange={(k, x) => setChanges((xs) => xs.map((c, j) => (j === k ? { ...c, ...x } : c)))} />
          {note && !items?.length ? <Muted>{note}</Muted> : null}
          {!items?.length ? <Button label={saving ? "Saving…" : "Save"} onPress={add} disabled={saving || !keep.length} /> : null}
        </Card>
      ) : null}
      {items?.length ? (
        <Card title="Claude's guesses">
          <Muted>Tap a food to see its macros or remove it. Fix portions before adding.</Muted>
          {items.map((i, k) => (
            <View key={k} style={{ paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: C.line, opacity: i.on ? 1 : 0.5 }}>
              <Pressable onPress={() => change(k, { open: !i.open })} accessibilityRole="button" accessibilityState={{ expanded: i.open }} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Pressable onPress={() => change(k, { on: !i.on })} hitSlop={10} accessibilityRole="checkbox" accessibilityLabel={`Include ${i.name}`} accessibilityState={{ checked: i.on }}>
                  <Ionicons name={i.on ? "checkmark-circle" : "ellipse-outline"} size={24} color={i.on ? C.mint : C.muted} />
                </Pressable>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 15, fontWeight: "600" }}>{i.name}</Text>
                  <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>{[i.portion, i.match_food_id ? "from my foods" : "new food", i.confidence < 0.6 ? "unsure" : null].filter(Boolean).join(" · ")}</Text>
                </View>
                <Text style={{ color: C.navy, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{i.adjust ? <Text style={{ color: C.muted, fontWeight: "400", textDecorationLine: "line-through" }}>{fmt(full(i).kcal)}</Text> : null}{i.adjust ? " " : ""}{fmt(macros(i).kcal)}</Text>
                <Ionicons name={i.open ? "chevron-up" : "chevron-down"} size={16} color={C.muted} />
              </Pressable>
              {i.adjust && i.on ? (
                <View style={{ flexDirection: "row", gap: 12, marginLeft: 36, marginTop: 4 }}>
                  <Text style={{ color: C.muted, fontSize: 13, flexShrink: 1 }}>{i.adjust.note}</Text>
                  <Pressable onPress={() => change(k, { adjust: null })} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Undo: ${i.adjust.note}, ${i.name}`}><Text style={{ color: C.blue, fontSize: 13, fontWeight: "700" }}>Undo</Text></Pressable>
                </View>
              ) : null}
              {i.open ? (
                <View style={{ paddingTop: 10 }}>
                  <ItemMacros
                    m={macros(i)}
                    name={i.name}
                    onRemove={() => setItems((xs) => xs && xs.filter((_, j) => j !== k))}
                  />
                </View>
              ) : null}
              {i.on ? (
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 14, marginTop: 6 }}>
                  <Text style={{ color: C.muted, fontSize: 13 }}>Servings</Text>
                  <Pressable onPress={() => change(k, { servings: Math.max(0.25, i.servings - (i.servings > 1 ? 0.5 : 0.25)) })} hitSlop={8} accessibilityLabel={`Less ${i.name}`}><Ionicons name="remove-circle-outline" size={28} color={C.blue} /></Pressable>
                  <Text style={{ color: C.navy, fontWeight: "700", minWidth: 32, textAlign: "center" }}>{fmtQty(i.servings)}</Text>
                  <Pressable onPress={() => change(k, { servings: i.servings + (i.servings >= 1 ? 0.5 : 0.25) })} hitSlop={8} accessibilityLabel={`More ${i.name}`}><Ionicons name="add-circle-outline" size={28} color={C.blue} /></Pressable>
                </View>
              ) : null}
            </View>
          ))}
          {note ? <Muted>{note}</Muted> : null}
          <Text style={{ color: C.muted, fontSize: 13, marginTop: 14, marginBottom: 6 }}>Anything different?</Text>
          <TextInput style={s.input} value={fix} onChangeText={setFix} maxLength={500} placeholder="only half the rice" placeholderTextColor={C.muted} returnKeyType="done" onSubmitEditing={adjust} accessibilityLabel="Anything different?" />
          {fixNote ? <Muted>{fixNote}</Muted> : null}
          <Button label={fixing ? "Reading…" : "Adjust"} kind="outline" onPress={adjust} disabled={fixing || saving || !fix.trim()} />
          <Button label={saving ? "Adding…" : `Add ${on.length} item${on.length === 1 ? "" : "s"} · ${fmt(total)} kcal${keep.length ? ` and save ${keep.length} change${keep.length === 1 ? "" : "s"}` : ""}`} onPress={add} disabled={saving || fixing || (!on.length && !keep.length)} />
        </Card>
      ) : null}
    </ScrollView>
  );
}

export { ScreenError as ErrorBoundary } from "@/ScreenError";
