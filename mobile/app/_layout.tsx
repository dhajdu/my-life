import { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as SplashScreen from "expo-splash-screen";
import { AuthProvider, useAuth } from "@/auth/session";
import { ToastProvider } from "@/toast";
import { C } from "@/ui";

SplashScreen.preventAutoHideAsync().catch(() => undefined);

// Signed out: only the sign-in screen. Signed in: the tabs.
function Gate() {
  const { status } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (status === "loading") return;
    SplashScreen.hideAsync().catch(() => undefined);
    const onSignIn = segments[0] === "sign-in";
    if (status === "signedOut" && !onSignIn) router.replace("/sign-in");
    if (status === "signedIn" && onSignIn) router.replace("/");
  }, [status, segments, router]);

  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerTintColor: C.blue, headerTitleStyle: { color: C.navy }, contentStyle: { backgroundColor: C.bg } }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="food/add" options={{ title: "Add food", presentation: "modal" }} />
        <Stack.Screen name="food/scan" options={{ title: "Scan a barcode", presentation: "modal" }} />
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
            <Gate />
          </AuthProvider>
        </ToastProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
