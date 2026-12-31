// Notifications: asks once, then keeps this phone's Expo push token on the
// signed-in user (user_metadata.push_tokens), where the website's alert job
// reads it (src/lib/life/push.ts). iPhone only until Android is set up.
import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as WebBrowser from "expo-web-browser";
import { pushTokens, withPushToken } from "@shared/push-tokens";
import { supabase } from "@/auth/supabase";
import { isSiteLink } from "@/sections";
import { C } from "@/ui";

const KEY = "push-token";

// Show alerts while the app is open too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

async function store(token: string, on: boolean): Promise<void> {
  const { data, error } = await supabase().auth.getUser();
  if (error) throw error;
  const have = pushTokens(data.user.user_metadata);
  if (have.includes(token) === on) return;
  const { error: saveError } = await supabase().auth.updateUser({ data: { push_tokens: withPushToken(have, token, on) } });
  if (saveError) throw saveError;
}

async function syncPush(): Promise<void> {
  if (Platform.OS !== "ios") return;
  let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (!granted && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
  const saved = await AsyncStorage.getItem(KEY);
  if (!granted) {
    if (saved) await forgetPush();
    return;
  }
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId });
  if (saved && saved !== token) await store(saved, false);
  await store(token, true);
  await AsyncStorage.setItem(KEY, token);
}

/** Stops notifications to this phone. Call before signing out. */
export async function forgetPush(): Promise<void> {
  const saved = await AsyncStorage.getItem(KEY);
  if (!saved) return;
  await store(saved, false);
  await AsyncStorage.removeItem(KEY);
}

/** Signs this phone up while signed in, and opens a tapped alert's page. */
export function usePush(signedIn: boolean): void {
  useEffect(() => {
    if (!signedIn) return;
    let running = false;
    // Again on every return to the app: permission may have changed in Settings.
    const sync = () => {
      if (running) return;
      running = true;
      syncPush().catch((e) => console.warn("Notifications:", e)).finally(() => { running = false; });
    };
    sync();
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") sync(); });
    return () => sub.remove();
  }, [signedIn]);

  const tapped = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const url = tapped?.notification.request.content.data?.url;
    if (!signedIn || typeof url !== "string" || !isSiteLink(url)) return;
    Notifications.clearLastNotificationResponse();
    WebBrowser.openBrowserAsync(url, { controlsColor: C.blue }).catch(() => undefined);
  }, [signedIn, tapped]);
}
