// The app's few building blocks, in the My Life colours.
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle, RefreshControl } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

export const C = { navy: "#04102D", blue: "#287BE8", magenta: "#D1458B", mint: "#6FF2C1", mintInk: "#157A5A", text: "#1c2740", muted: "#5b6780", line: "#dfe4ee", bg: "#f6f8fc", card: "#ffffff" };

export function Screen({ title, sub, right, children, refreshing, onRefresh }: { title: string; sub?: string; right?: ReactNode; children: ReactNode; refreshing?: boolean; onRefresh?: () => void }) {
  return (
    <SafeAreaView style={s.safe} edges={["top"]}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled" refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}>
        <View style={s.head}>
          <View style={{ flex: 1 }}>
            {sub ? <Text style={s.sub} numberOfLines={1}>{sub}</Text> : null}
            <Text style={s.title} numberOfLines={1}>{title}</Text>
          </View>
          {right}
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ title, right, children, style }: { title?: string; right?: ReactNode; children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[s.card, style]}>
      {title ? (
        <View style={s.cardHead}>
          <Text style={s.cardTitle} numberOfLines={2}>{title}</Text>
          {right ? <View style={{ flexShrink: 0, maxWidth: "50%" }}>{right}</View> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Row({ label, value, onPress, muted }: { label: string; value?: string; onPress?: () => void; muted?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? "button" : undefined} style={({ pressed }) => [s.row, onPress && { minHeight: 44 }, pressed && { opacity: 0.6 }]}>
      <Text style={[s.rowLabel, muted && { color: C.muted }]} numberOfLines={2}>{label}</Text>
      {value ? <Text style={s.rowValue} numberOfLines={1}>{value}</Text> : null}
      {onPress ? <Ionicons name="chevron-forward" size={16} color={C.muted} style={{ flexShrink: 0 }} /> : null}
    </Pressable>
  );
}

export function Button({ label, onPress, kind = "solid", disabled }: { label: string; onPress: () => void; kind?: "solid" | "outline"; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [s.btn, kind === "outline" && s.btnOutline, (pressed || disabled) && { opacity: 0.5 }]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[s.btnText, kind === "outline" && { color: C.blue }]}>{label}</Text>
    </Pressable>
  );
}

// A row of choices that never wraps: equal segments, one selected.
export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.segItem, on && s.segOn]}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[s.segText, on && { color: C.navy }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}<Text style={s.statUnit}>{unit ? ` ${unit}` : ""}</Text></Text>
      <Text style={s.statLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function Bar({ value, max, color = C.blue }: { value: number; max: number | null; color?: string }) {
  const pct = max && max > 0 ? Math.min(1, value / max) : 0;
  return (
    <View style={s.track}><View style={[s.fill, { width: `${pct * 100}%`, backgroundColor: value > (max ?? Infinity) ? C.magenta : color }]} /></View>
  );
}

export const Loading = () => <ActivityIndicator style={{ marginTop: 40 }} color={C.blue} />;
export const Err = ({ msg }: { msg: string }) => <Text style={{ color: C.magenta, marginVertical: 8 }}>{msg}</Text>;
export const Muted = ({ children }: { children: ReactNode }) => <Text style={{ color: C.muted, fontSize: 14 }}>{children}</Text>;

export const fmt = (v: number | null | undefined, digits = 0) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : v.toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits }));

export const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.bg },
  scroll: { padding: 16, paddingBottom: 48 },
  head: { flexDirection: "row", alignItems: "flex-end", marginBottom: 12 },
  sub: { color: C.muted, fontSize: 13, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.5 },
  title: { color: C.navy, fontSize: 28, fontWeight: "800" },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 16, marginBottom: 12, shadowColor: C.navy, shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  cardHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 12 },
  cardTitle: { color: C.navy, fontSize: 17, fontWeight: "700", flex: 1 },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line, gap: 12 },
  rowLabel: { color: C.text, fontSize: 15, flex: 1 },
  rowValue: { color: C.navy, fontSize: 15, fontWeight: "600", flexShrink: 0, maxWidth: "60%", textAlign: "right", fontVariant: ["tabular-nums"] },
  btn: { backgroundColor: C.blue, borderRadius: 999, minHeight: 44, justifyContent: "center", paddingVertical: 10, paddingHorizontal: 12, alignItems: "center", marginTop: 8 },
  btnOutline: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: C.blue },
  btnText: { color: "#fff", fontWeight: "700", fontSize: 15 },
  stat: { flex: 1, alignItems: "center", paddingVertical: 6 },
  statValue: { color: C.navy, fontSize: 22, fontWeight: "800" },
  statUnit: { fontSize: 13, fontWeight: "600", color: C.muted },
  statLabel: { color: C.muted, fontSize: 12, marginTop: 2 },
  track: { height: 8, backgroundColor: "#e6ebf3", borderRadius: 4, overflow: "hidden", flex: 1 },
  fill: { height: "100%", borderRadius: 4 },
  input: { borderWidth: 1.5, borderColor: C.line, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: C.text, backgroundColor: "#fff" },
  stats: { flexDirection: "row" },
  seg: { flexDirection: "row", backgroundColor: "#e6ebf3", borderRadius: 10, padding: 3, marginBottom: 12 },
  segItem: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 7, paddingHorizontal: 4, borderRadius: 8 },
  segOn: { backgroundColor: "#fff", shadowColor: C.navy, shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  segText: { color: C.muted, fontWeight: "600", fontSize: 14 },
});
