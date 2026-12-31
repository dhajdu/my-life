import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { FoodChange } from "@/lib/nutrition";
import { C, fmt } from "@/ui";

export type Kept = FoodChange & { on: boolean; repeat: boolean };

const Was = ({ from, to }: { from: number; to: number }) => (
  <>
    {Math.round(from) === Math.round(to) ? null : <Text style={{ color: C.muted, fontWeight: "400", textDecorationLine: "line-through" }}>{fmt(from)}</Text>}
    {Math.round(from) === Math.round(to) ? "" : " "}
    {fmt(to)}
  </>
);

// The changes Claude proposes to logged food, before and after, to tick or
// untick. "Every time" keeps the change on the food for the next time I log it.
export function FoodChanges({ changes, onChange }: { changes: Kept[]; onChange: (k: number, x: Partial<Kept>) => void }) {
  return changes.map((c, k) => (
    <View key={c.log_id} style={{ paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: C.line, opacity: c.on ? 1 : 0.5 }}>
      <Pressable onPress={() => onChange(k, { on: !c.on })} accessibilityRole="checkbox" accessibilityLabel={`${c.name}: ${c.servings > 0 ? c.note : "remove"}, ${fmt(c.from.kcal)} to ${fmt(c.kcal)} calories`} accessibilityState={{ checked: c.on }} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Ionicons name={c.on ? "checkmark-circle" : "ellipse-outline"} size={24} color={c.on ? C.mint : C.muted} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontSize: 15, fontWeight: "600" }}>{c.name}</Text>
          <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>{c.servings > 0 ? c.note : "Remove it"}</Text>
        </View>
        <Text style={{ color: C.mint, fontWeight: "700", fontVariant: ["tabular-nums"] }}><Was from={c.from.kcal} to={c.kcal} /> kcal</Text>
      </Pressable>
      {c.servings > 0 ? (
        <View style={{ flexDirection: "row", gap: 18, marginTop: 8, marginLeft: 36 }}>
          {([["Protein", "protein_g"], ["Carbs", "carbs_g"], ["Fat", "fat_g"]] as const).map(([label, m]) => (
            <View key={m}>
              <Text style={{ color: C.muted, fontSize: 12 }}>{label}</Text>
              <Text style={{ color: C.navy, fontSize: 15, fontWeight: "700", fontVariant: ["tabular-nums"] }}><Was from={c.from[m]} to={c[m]} /> g</Text>
            </View>
          ))}
        </View>
      ) : null}
      {c.servings > 0 && c.can_repeat && c.on ? (
        <Pressable onPress={() => onChange(k, { repeat: !c.repeat })} hitSlop={6} accessibilityRole="checkbox" accessibilityState={{ checked: c.repeat }} style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12, marginLeft: 36 }}>
          <Ionicons name={c.repeat ? "checkbox" : "square-outline"} size={22} color={c.repeat ? C.mint : C.muted} />
          <Text style={{ color: C.text, fontSize: 14, flexShrink: 1 }}>Do this every time I log this food</Text>
        </Pressable>
      ) : null}
    </View>
  ));
}
