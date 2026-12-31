// My meal photos, as on the website (docs/plans/food-photos-mockup.html): a
// banner across the top of a meal card, round thumbnails on its foods, square
// tiles for the week, and a full-screen viewer that swipes between photos.
import { useState } from "react";
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { foodIcon, MEAL_LABEL, photosOf, type LogRow } from "@/lib/nutrition";
import { C, fmt } from "@/ui";

export type Shot = { url: string; title: string; rows: LogRow[] };
type Urls = Map<string, string>;

// `when` joins the meal's name above an opened photo.
export const shotsOf = (rows: LogRow[], urls: Urls, when?: string): Shot[] =>
  photosOf(rows).flatMap((p) => {
    const url = urls.get(p.path);
    return url ? [{ url, title: [MEAL_LABEL[p.rows[0].meal], when].filter(Boolean).join(", "), rows: p.rows }] : [];
  });

const MAX = 5;
const names = (x: Shot) => x.rows.map((r) => r.name).join(", ");

function Photo({ shot, onPress, more = 0 }: { shot: Shot; onPress: () => void; more?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="imagebutton" accessibilityLabel={`Open photo: ${names(shot)}`} style={({ pressed }) => [{ flex: 1, backgroundColor: C.raised }, pressed && { opacity: 0.8 }]}>
      <Image source={{ uri: shot.url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      {more ? (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(4,16,45,0.5)", alignItems: "center", justifyContent: "center" }]}>
          <Text style={{ color: "#fff", fontSize: 22, fontWeight: "700" }}>+{more}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

// Fills the top of a Card, over its padding. One or two photos side by side;
// three or five with the first one large; four in a square.
export function Banner({ shots, label, kcal }: { shots: Shot[]; label: string; kcal: number }) {
  const [open, setOpen] = useState<number | null>(null);
  const n = Math.min(shots.length, MAX);
  const columns = n === 1 ? [[0]] : n === 2 ? [[0], [1]] : n === 3 ? [[0], [1, 2]] : n === 4 ? [[0, 2], [1, 3]] : [[0], [1, 3], [2, 4]];
  const lead = n === 3 ? 1.7 : n === 5 ? 2 : 1;
  return (
    <View style={{ height: 260, margin: -16, marginBottom: 6, borderTopLeftRadius: 19, borderTopRightRadius: 19, overflow: "hidden" }}>
      <View style={{ flex: 1, flexDirection: "row", gap: 3 }}>
        {columns.map((col, c) => (
          <View key={c} style={{ flex: c === 0 ? lead : 1, gap: 3 }}>
            {col.map((i) => <Photo key={i} shot={shots[i]} onPress={() => setOpen(i)} more={i === MAX - 1 ? shots.length - MAX : 0} />)}
          </View>
        ))}
      </View>
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 110, justifyContent: "flex-end" }}>
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#04102D" stopOpacity="0" />
              <Stop offset="1" stopColor="#04102D" stopOpacity="0.85" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#shade)" />
        </Svg>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingHorizontal: 16, paddingBottom: 12 }}>
          <Text style={{ color: "#fff", fontSize: 24, fontWeight: "800", letterSpacing: -0.4 }}>{label}</Text>
          <Text style={{ color: "#fff", fontSize: 16, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{fmt(kcal)} kcal</Text>
        </View>
      </View>
      <Viewer shots={shots} at={open} onClose={() => setOpen(null)} />
    </View>
  );
}

export function Thumb({ row, urls }: { row: LogRow; urls: Urls }) {
  const url = row.photo_path ? urls.get(row.photo_path) : undefined;
  return (
    <View style={{ width: 40, height: 40, borderRadius: 20, overflow: "hidden", backgroundColor: C.raised, alignItems: "center", justifyContent: "center" }}>
      {url ? <Image source={{ uri: url }} style={{ width: 40, height: 40 }} resizeMode="cover" /> : <Text style={{ fontSize: 20 }}>{foodIcon(row.name)}</Text>}
    </View>
  );
}

// A day's photos, then one icon per kind of food without a photo.
export function Tiles({ rows, urls, when }: { rows: LogRow[]; urls: Urls; when: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const shots = shotsOf(rows, urls, when);
  const icons = [...new Set(rows.filter((r) => !r.photo_path || !urls.has(r.photo_path)).map((r) => foodIcon(r.name)))];
  const tile = { width: "33.33%", aspectRatio: 1, padding: 3 } as const;
  const inner = { flex: 1, borderRadius: 12, overflow: "hidden" } as const;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", margin: -3 }}>
      {shots.map((x, i) => <View key={x.url} style={tile}><View style={inner}><Photo shot={x} onPress={() => setOpen(i)} /></View></View>)}
      {icons.map((x) => (
        <View key={x} style={tile}><View style={[inner, { backgroundColor: C.raised, alignItems: "center", justifyContent: "center" }]}><Text style={{ fontSize: 32 }}>{x}</Text></View></View>
      ))}
      <Viewer shots={shots} at={open} onClose={() => setOpen(null)} />
    </View>
  );
}

function Viewer({ shots, at, onClose }: { shots: Shot[]; at: number | null; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  return (
    <Modal visible={at !== null} animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: "#000" }}>
        <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} contentOffset={{ x: (at ?? 0) * width, y: 0 }}>
          {shots.map((x) => (
            <View key={x.url} style={{ width, paddingTop: inset.top, paddingBottom: inset.bottom + 12 }}>
              <Image source={{ uri: x.url }} style={{ width, height: height * 0.62 }} resizeMode="contain" accessibilityLabel={names(x)} />
              <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18 }}>
                <Text style={{ color: "#fff", fontSize: 18, fontWeight: "700", marginBottom: 6 }}>{x.title}</Text>
                {x.rows.map((r) => (
                  <View key={r.id} style={{ flexDirection: "row", justifyContent: "space-between", gap: 14, paddingVertical: 8, borderTopWidth: 0.5, borderTopColor: C.line2 }}>
                    <Text style={{ color: C.text, fontSize: 15, flex: 1 }}>{r.name}</Text>
                    <Text style={{ color: C.muted, fontSize: 15, fontVariant: ["tabular-nums"] }}>{fmt(r.kcal)} kcal</Text>
                  </View>
                ))}
              </ScrollView>
            </View>
          ))}
        </ScrollView>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={{ position: "absolute", top: inset.top + 8, right: 14, width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(4,16,45,0.7)", alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="close" size={24} color="#fff" />
        </Pressable>
      </View>
    </Modal>
  );
}
