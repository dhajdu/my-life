import { useCallback, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useFocusEffect, useRouter, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { GROUPS, SECTIONS } from "@/sections";
import { getPins, setPin } from "@/lib/pins";
import { supabase } from "@/auth/supabase";
import { forgetPush } from "@/lib/push";
import { useToast } from "@/toast";
import { C, Card, Muted, Screen } from "@/ui";
import { glow, N } from "@/neon";

const TILE = [N.mint, N.magenta, N.blue, N.yellow, N.violet];

type Item = { key: string; title: string; path: string; icon: string; href?: string; group?: string };

// What the box finds besides the groups: the tabs and The One Thing's tabs.
const ELSEWHERE: Item[] = [
  { key: "today", title: "Today", path: "/", icon: "sunny-outline", group: "Tab" },
  { key: "one-thing", title: "The One Thing", path: "/one-thing", icon: "flag-outline", group: "Tab" },
  { key: "goals", title: "Edit goals", path: "/goals", icon: "trophy-outline", group: "The One Thing" },
  { key: "record", title: "Track record", path: "/goals/record", icon: "time-outline", group: "The One Thing" },
  { key: "travel", title: "Travel", path: "/travel", icon: "airplane-outline", group: "Tab" },
];

// More, as the web sidebar: a box that finds a page or asks a question, the
// pinned pages (shared with the web), then Health, EO, Marketing and Settings.
// The star on a row pins it.
export default function More() {
  const router = useRouter();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [pins, setPins] = useState<string[]>([]);

  useFocusEffect(useCallback(() => { getPins().then(setPins).catch(() => undefined); }, []));

  const toggle = (it: Item) => {
    if (!it.href) return;
    const on = !pins.includes(it.href);
    const before = pins;
    setPins(on ? [...pins, it.href] : pins.filter((h) => h !== it.href));
    Haptics.selectionAsync().catch(() => undefined);
    setPin(it.href, on).catch((e) => {
      setPins(before);
      toast({ text: e instanceof Error ? e.message : String(e), tone: "error" });
    });
  };

  const open = (path: string) => router.push(path as Href);
  const ask = () => q.trim() && router.push(`/ask?q=${encodeURIComponent(q.trim())}` as Href);

  const row = (it: Item, line: boolean, hint?: string) => {
    const pinned = !!it.href && pins.includes(it.href);
    return (
      <View key={it.key} style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: line ? 0.5 : 0, borderBottomColor: C.line }}>
        <Pressable onPress={() => open(it.path)} style={({ pressed }) => [{ flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 }, pressed && { opacity: 0.5 }]}>
          <Ionicons name={it.icon as keyof typeof Ionicons.glyphMap} size={20} color={N.violet} />
          <Text style={{ flex: 1, color: C.text, fontSize: 16 }}>{it.title}</Text>
          {hint ? <Text style={{ color: C.muted, fontSize: 13 }}>{hint}</Text> : null}
        </Pressable>
        {it.href ? (
          <Pressable onPress={() => toggle(it)} hitSlop={8} accessibilityRole="button" accessibilityLabel={pinned ? `Unpin ${it.title}` : `Pin ${it.title}`} style={{ paddingLeft: 12, paddingVertical: 11 }}>
            <Ionicons name={pinned ? "star" : "star-outline"} size={18} color={pinned ? C.yellow : C.line2} />
          </Pressable>
        ) : null}
      </View>
    );
  };

  const needle = q.trim().toLowerCase();
  const hits = needle
    ? [...ELSEWHERE, ...SECTIONS].filter((it) => it.title.toLowerCase().includes(needle) || (it.group ?? "").toLowerCase().includes(needle))
    : [];
  const pinned = pins.map((h) => SECTIONS.find((sec) => sec.href === h)).filter((sec): sec is (typeof SECTIONS)[number] => !!sec);

  return (
    <Screen title="More" sub="All of My Life">
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: N.raised, borderWidth: 1, borderColor: "rgba(181,123,255,0.5)", borderRadius: 16, paddingHorizontal: 14, marginBottom: 14, ...glow(N.violet, 12, 0.35) }}>
        <Ionicons name="search" size={18} color={N.violet} />
        <TextInput
          value={q}
          onChangeText={setQ}
          onSubmitEditing={ask}
          placeholder="Search or ask"
          placeholderTextColor={C.muted}
          returnKeyType="search"
          autoCorrect={false}
          clearButtonMode="while-editing"
          style={{ flex: 1, paddingVertical: 11, fontSize: 16, color: C.text }}
        />
      </View>

      {needle ? (
        <Card>
          {hits.map((it) => row(it, true, it.group))}
          <Pressable onPress={ask} style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 }, pressed && { opacity: 0.5 }]}>
            <Ionicons name="chatbubble-ellipses-outline" size={20} color={C.magenta} />
            <Text style={{ flex: 1, color: C.text, fontSize: 16 }} numberOfLines={2}>Ask: “{q.trim()}”</Text>
            <Ionicons name="arrow-forward" size={16} color={C.muted} />
          </Pressable>
        </Card>
      ) : (
        <>
          <Text style={{ color: C.navy, fontSize: 17, fontWeight: "800", marginBottom: 10 }}>Pinned</Text>
          {pinned.length ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 16 }}>
              {pinned.map((it, i) => {
                const c = TILE[i % TILE.length];
                return (
                  <Pressable key={it.key} onPress={() => open(it.path)} onLongPress={() => toggle(it)} style={({ pressed }) => [{ width: "31%", aspectRatio: 1, borderRadius: 20, padding: 12, justifyContent: "space-between", backgroundColor: N.glass, borderWidth: 1, borderColor: c, ...glow(c, 12, 0.45) }, pressed && { transform: [{ scale: 0.96 }] }]}>
                    <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c }}>
                      <Ionicons name={it.icon as keyof typeof Ionicons.glyphMap} size={20} color={N.onAccent} />
                    </View>
                    <Text style={{ color: C.navy, fontWeight: "700", fontSize: 13 }} numberOfLines={2}>{it.title}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <Card><Muted>Tap a star to keep a page here and in the web sidebar.</Muted></Card>
          )}
          {GROUPS.map((g) => (
            <Card key={g} title={g}>
              {SECTIONS.filter((x) => x.group === g).map((it, i, all) => row(it, i < all.length - 1))}
            </Card>
          ))}
          <Pressable onPress={() => forgetPush().catch(() => undefined).finally(() => supabase().auth.signOut())} style={{ marginTop: 20, alignItems: "center" }}>
            <Text style={{ color: C.magenta, fontWeight: "600" }}>Sign out</Text>
          </Pressable>
        </>
      )}
    </Screen>
  );
}

export { ScreenError as ErrorBoundary } from "@/ScreenError";
