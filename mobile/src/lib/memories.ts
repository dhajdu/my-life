// Memories, as /life/memories: photos imported from Google Photos into the
// private `memories` bucket. Rows under RLS; thumbnails and the full-size copy
// by signed URL; the import through the site API, which holds the Google token.
import { supabase } from "@/auth/supabase";
import { api } from "./api";
import { signedUrl, signedUrls } from "./signed";

export type Memory = { id: string; thumb_path: string; taken_at: string; caption: string | null };
export type MemoryDetail = Memory & { width: number | null; height: number | null; filename: string | null; camera: string | null };

export async function listMemories(): Promise<{ memories: Memory[]; thumbs: Record<string, string> }> {
  const { data, error } = await supabase().from("memories").select("id, thumb_path, taken_at, caption").order("taken_at", { ascending: false }).limit(600);
  if (error) throw new Error(error.message);
  const memories = (data ?? []) as Memory[];
  const thumbs = await signedUrls("memory-thumb", memories.map((m) => m.id));
  return { memories, thumbs };
}

export async function getMemory(id: string): Promise<{ memory: MemoryDetail | null; url: string | null }> {
  const { data, error } = await supabase().from("memories").select("id, thumb_path, taken_at, caption, width, height, filename, camera").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { memory: null, url: null };
  return { memory: data as MemoryDetail, url: await signedUrl("memory", id) };
}

// The Google Photos picker: open a session, then pull what was picked in batches.
export type Picker = { sessionId: string; pickerUri: string; deadline: number | null };
export type ImportStep = { ready: boolean; imported?: number; remaining?: number; skipped?: number; total?: number };

export const startPicker = () => api<Picker>("/api/life/memories/picker", {});
export const importBatch = (sessionId: string) => api<ImportStep>("/api/life/memories/import", { sessionId });

// Day and month keys in the phone's time zone, which is the owner's.
export const monthLabel = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", year: "numeric" });
export const dayLabel = (iso: string) => new Date(iso).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" });
export const monthDay = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
