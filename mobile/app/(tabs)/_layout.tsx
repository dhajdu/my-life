import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, Text, View, type LayoutChangeEvent } from "react-native";
import { TopTabs, type MaterialTopTabBarProps } from "expo-router/js-top-tabs";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { glow, N, TAB_COLOR } from "@/neon";
import { C } from "@/ui";

type Icon = keyof typeof Ionicons.glyphMap;
const TABS: { name: string; title: string; icon: Icon; on: Icon }[] = [
  { name: "index", title: "Today", icon: "sunny-outline", on: "sunny" },
  { name: "one-thing", title: "One", icon: "flag-outline", on: "flag" },
  { name: "travel", title: "Travel", icon: "airplane-outline", on: "airplane" },
  { name: "food", title: "Food", icon: "restaurant-outline", on: "restaurant" },
  { name: "more", title: "More", icon: "ellipsis-horizontal-circle-outline", on: "ellipsis-horizontal-circle" },
];

// The web's three everyday rows (Today, The One Thing, Travel), Food, and More
// with the pins and everything else (src/sections.ts). Swipe left and right
// between them; the glowing pill follows your finger.
export default function TabsLayout() {
  return (
    <TopTabs tabBarPosition="bottom" tabBar={(p) => <NeonTabBar {...p} />} screenOptions={{ swipeEnabled: true, lazy: true, lazyPreloadDistance: 1 }} style={{ backgroundColor: C.bg }}>
      {TABS.map((t) => (
        <TopTabs.Screen key={t.name} name={t.name} options={{ title: t.title }} />
      ))}
    </TopTabs>
  );
}

function NeonTabBar({ state, position, navigateToTab, insets }: MaterialTopTabBarProps) {
  const [w, setW] = useState(0);
  const last = useRef(state.index);
  useEffect(() => {
    if (last.current !== state.index) Haptics.selectionAsync().catch(() => undefined);
    last.current = state.index;
  }, [state.index]);

  const n = state.routes.length;
  const slot = w / n;
  const range = state.routes.map((_, i) => i);
  const x = n > 1 ? position.interpolate({ inputRange: range, outputRange: range.map((i) => i * slot), extrapolate: "clamp" }) : 0;
  const colors = state.routes.map((r) => TAB_COLOR[r.name] ?? N.mint);
  const bg = n > 1 ? position.interpolate({ inputRange: range, outputRange: colors }) : colors[0];
  const active = colors[state.index];

  return (
    <View style={{ position: "absolute", left: 14, right: 14, bottom: Math.max(insets.bottom - 6, 10) }}>
      <View
        onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width - 12)}
        style={{ flexDirection: "row", padding: 6, borderRadius: 30, backgroundColor: "rgba(11,15,42,0.92)", borderWidth: 1, borderColor: N.line2, ...glow(active, 22, 0.35) }}
      >
        {w ? (
          <Animated.View
            pointerEvents="none"
            style={{ position: "absolute", top: 6, bottom: 6, left: 6, width: slot, borderRadius: 24, backgroundColor: bg, transform: [{ translateX: x }], ...glow(active, 14, 0.8) }}
          />
        ) : null}
        {state.routes.map((r, i) => {
          const t = TABS.find((x) => x.name === r.name);
          const on = i === state.index;
          return (
            <Pressable key={r.key} onPress={() => navigateToTab(r.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={t?.title} style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: 7, gap: 2 }}>
              <Ionicons name={(on ? t?.on : t?.icon) ?? "ellipse"} size={22} color={on ? N.onAccent : N.muted} />
              <Text style={{ fontSize: 10, fontWeight: "800", color: on ? N.onAccent : N.muted }} numberOfLines={1}>{t?.title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
