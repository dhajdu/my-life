// The life areas, which the timeline groups its rows by.
import { supabase } from "@/auth/supabase";

export type AreaRow = { id: string; slug: string; name: string; sort_order: number; description: string | null };

export async function getAreas(): Promise<AreaRow[]> {
  const { data, error } = await supabase().from("areas").select("id, slug, name, sort_order, description").order("sort_order");
  if (error) throw new Error(error.message);
  return (data ?? []) as AreaRow[];
}
