import { Stack } from "expo-router";
import { C } from "@/ui";

// Travel is a tab with its own stack, so Current, Upcoming, Past, Map and a
// trip all open inside it with the tab bar still showing.
export const unstable_settings = { initialRouteName: "index" };

export default function TravelLayout() {
  return <Stack screenOptions={{ headerTintColor: C.mint, headerTitleStyle: { color: C.navy }, headerStyle: { backgroundColor: C.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: C.bg } }} />;
}

export { ScreenError as ErrorBoundary } from "@/ScreenError";
