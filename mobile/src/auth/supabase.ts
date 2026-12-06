// The Supabase client: the same project and publishable key as the
// website. The app reads and writes tables directly, under the same owner RLS.
// The session lives in the iPhone keychain (expo-secure-store), chunked.
import { AppState } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/config";
import { chunkedStorage } from "./storage";

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient {
  if (client) return client;
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) {
    throw new Error("EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set at build time (eas.json).");
  }
  client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { storage: chunkedStorage(SecureStore), autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
  });
  const auth = client.auth;
  AppState.addEventListener("change", (state) => {
    if (state === "active") auth.startAutoRefresh();
    else auth.stopAutoRefresh();
  });
  return client;
}
