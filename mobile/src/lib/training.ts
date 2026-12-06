// Training, as the website's src/lib/life/training.ts: workouts (sessions and
// sports) with their plan lines and done sets. Rows come from a coaching
// Performance sync (source 'ppc') or by hand (source 'manual').
import { supabase } from "@/auth/supabase";

export const KINDS = ["coach_session", "own_session", "tennis", "pickleball", "other"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_LABEL: Record<Kind, string> = {
  coach_session: "With coach",
  own_session: "On my own",
  tennis: "Tennis",
  pickleball: "Pickleball",
  other: "Other",
};

export type WorkoutLine = {
  id: string; position: number; block: string | null; set_no: number | null; planned: string | null;
  reps: number | null; load_kg: number | null; seconds: number | null; rpe: number | null;
  exercises: { name: string } | null;
};

export type Workout = {
  id: string; local_date: string; started_at: string | null; duration_min: number | null; kind: Kind;
  title: string | null; sport: string | null; session_rpe: number | null; coach_note: string | null; note: string | null;
  source: string;
};

const COLS = "id, local_date, started_at, duration_min, kind, title, sport, session_rpe, coach_note, note, source";

export async function getWorkouts(from: string): Promise<Workout[]> {
  const { data, error } = await supabase()
    .from("workouts")
    .select(COLS)
    .gte("local_date", from)
    .order("local_date", { ascending: false })
    .order("started_at", { ascending: false, nullsFirst: false });
  if (error) throw error;
  return (data ?? []) as Workout[];
}

export async function getWorkout(id: string): Promise<{ workout: Workout; lines: WorkoutLine[] } | null> {
  const { data, error } = await supabase()
    .from("workouts")
    .select(`${COLS}, workout_sets(id, position, block, set_no, planned, reps, load_kg, seconds, rpe, exercises(name))`)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { workout_sets, ...workout } = data as unknown as Workout & { workout_sets: WorkoutLine[] };
  return { workout, lines: [...workout_sets].sort((a, b) => a.position - b.position) };
}

// A workout logged by hand. The sync never touches manual rows.
export async function logWorkout(local_date: string, kind: Kind): Promise<string> {
  const { data, error } = await supabase().from("workouts").insert({ local_date, kind }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

export async function deleteWorkout(id: string): Promise<void> {
  const { error } = await supabase().from("workouts").delete().eq("id", id).eq("source", "manual");
  if (error) throw error;
}

// The workout's name for a list: its title, else its sport, else its kind.
export function workoutName(w: Pick<Workout, "kind" | "title" | "sport">): string {
  if (w.title) return w.title;
  if (w.sport) return w.sport.charAt(0).toUpperCase() + w.sport.slice(1);
  return KIND_LABEL[w.kind];
}

// One done set as "60 kg × 8", "45 s", or "× 10".
export function setText(s: Pick<WorkoutLine, "reps" | "load_kg" | "seconds">): string {
  const parts = [s.load_kg !== null ? `${Number(s.load_kg)} kg` : null, s.reps !== null ? `× ${s.reps}` : null, s.seconds !== null ? `${s.seconds} s` : null];
  return parts.filter(Boolean).join(" ") || "done";
}

// Groups a workout's rows by exercise, in plan order: each group has its plan
// line (if any) and the sets done.
export function byExercise(lines: WorkoutLine[]) {
  const groups: { key: string; block: string | null; name: string; planned: string | null; sets: WorkoutLine[] }[] = [];
  for (const l of lines) {
    const name = l.exercises?.name ?? "Exercise";
    const key = `${l.block ?? ""}|${name}`;
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, block: l.block, name, planned: null, sets: [] }));
    if (l.set_no === null) g.planned = l.planned;
    else g.sets.push(l);
  }
  return groups;
}
