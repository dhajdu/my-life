// Public build-time settings (mobile/eas.json, build.base.env). None is a secret:
// the publishable key is safe in an app, and RLS (owner_id = auth.uid()) guards every row.
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL ?? "";
