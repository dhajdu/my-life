// Pinned pages, shared with the web sidebar through `nav_pins` (one row per
// pinned /life href, owner-only under RLS).
import { supabase } from "@/auth/supabase";

export async function getPins(): Promise<string[]> {
  const { data, error } = await supabase().from("nav_pins").select("href").order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: { href: string }) => r.href);
}

export async function setPin(href: string, pinned: boolean): Promise<void> {
  const { error } = pinned
    ? await supabase().from("nav_pins").upsert({ href }, { onConflict: "owner_id,href", ignoreDuplicates: true })
    : await supabase().from("nav_pins").delete().eq("href", href);
  if (error) throw new Error(error.message);
}
