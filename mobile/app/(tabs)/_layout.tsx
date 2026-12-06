import { Tabs } from "expo-router";
import type { ColorValue } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { C } from "@/ui";

type Icon = keyof typeof Ionicons.glyphMap;
const icon = (name: Icon) => ({ color, size }: { color: ColorValue; size: number }) => <Ionicons name={name} color={color as string} size={size} />;

// The web's three everyday rows (Today, The One Thing, Travel), Food, and More
// with the pins and everything else (src/sections.ts).
export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.blue, tabBarInactiveTintColor: C.muted }}>
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: icon("sunny-outline") }} />
      <Tabs.Screen
        name="one-thing"
        options={{ title: "The One Thing", tabBarIcon: icon("flag-outline"), headerShown: true, headerTintColor: C.blue, headerTitleStyle: { color: C.navy }, headerShadowVisible: false, headerStyle: { backgroundColor: C.bg } }}
      />
      <Tabs.Screen name="travel" options={{ title: "Travel", tabBarIcon: icon("airplane-outline") }} />
      <Tabs.Screen name="food" options={{ title: "Food", tabBarIcon: icon("restaurant-outline") }} />
      <Tabs.Screen name="more" options={{ title: "More", tabBarIcon: icon("ellipsis-horizontal-circle-outline") }} />
    </Tabs>
  );
}
