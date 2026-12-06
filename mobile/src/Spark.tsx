import { Text, View } from "react-native";
import type { Point } from "@/lib/metrics";
import { C } from "@/ui";

// Small daily bars for the last days, newest on the right.
export function Bars({ points, days = 14, max, color = C.blue }: { points: Point[]; days?: number; max?: number; color?: string }) {
  const pts = points.slice(-days);
  const top = max ?? Math.max(1, ...pts.map((p) => p.value));
  if (!pts.length) return <Text style={{ color: C.muted }}>No data yet.</Text>;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", height: 64, gap: 4, marginTop: 6 }}>
      {pts.map((p) => (
        <View key={p.date} style={{ flex: 1, height: Math.max(3, (p.value / top) * 64), backgroundColor: color, borderRadius: 3 }} />
      ))}
    </View>
  );
}
