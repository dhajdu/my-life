import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Macros } from "@/lib/nutrition";
import { C, fmt } from "@/ui";

// What opens under a tapped food: its protein, carbs and fat, and Remove.
export function ItemMacros({ m, name, onRemove }: { m: Omit<Macros, "kcal">; name: string; onRemove: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 18, paddingBottom: 12 }}>
      {([["Protein", m.protein_g], ["Carbs", m.carbs_g], ["Fat", m.fat_g]] as const).map(([label, v]) => (
        <View key={label}>
          <Text style={{ color: C.muted, fontSize: 12 }}>{label}</Text>
          <Text style={{ color: C.navy, fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{fmt(v)} g</Text>
        </View>
      ))}
      <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${name}`} style={{ marginLeft: "auto", flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Ionicons name="trash-outline" size={18} color={C.magenta} />
        <Text style={{ color: C.magenta, fontWeight: "700" }}>Remove</Text>
      </Pressable>
    </View>
  );
}
