import { useEffect } from "react";
import { DarkTheme, Stack, ThemeProvider, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { AuthProvider, useAuth } from "@/auth/session";
import { usePush } from "@/lib/push";
import { ToastProvider } from "@/toast";
import { C } from "@/ui";

const THEME = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: C.bg, text: C.navy, primary: C.mint, border: C.line } };

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Signed out: only the sign-in screen. Signed in: the tabs.
function Gate() {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  usePush(status === "signedIn");
  useEffect(() => {
    if (status === "loading") return;
    SplashScreen.hideAsync().catch(() => undefined);
    const onSignIn = segments[0] === "sign-in";
    if (status === "signedOut" && !onSignIn) router.replace("/sign-in");
    if (status === "signedIn" && onSignIn) router.replace("/");
  }, [status, segments, router]);

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerTintColor: C.mint, headerTitleStyle: { color: C.navy }, headerStyle: { backgroundColor: C.bg }, headerShadowVisible: false, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="food/add" options={{ title: "Add food", presentation: "modal" }} />
        <Stack.Screen name="food/describe" options={{ title: "Describe or photo", presentation: "modal" }} />
        <Stack.Screen name="food/adjust" options={{ title: "Adjust", presentation: "modal" }} />
        <Stack.Screen name="food/week" options={{ title: "What you ate", headerBackTitle: "Food" }} />
        <Stack.Screen name="food/scan" options={{ title: "Scan a barcode", presentation: "modal" }} />
        <Stack.Screen name="focus" options={{ headerShown: false, presentation: "fullScreenModal", animation: "fade" }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ToastProvider>
          <AuthProvider>
            <ThemeProvider value={THEME}>
              <Gate />
            </ThemeProvider>
          </AuthProvider>
        </ToastProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
