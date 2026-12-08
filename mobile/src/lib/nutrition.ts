// Food logging against foods, food_log and nutrition_targets, the
// same tables as /life/health/nutrition. Types and maths are the website's own
// (src/lib/life/shared), so both show the same numbers.
import * as Crypto from "expo-crypto";
import { supabase } from "@/auth/supabase";
import { budgetOn, macroGrams, MEALS, scale, sum, type Food, type MacroPreset, type LogRow, type Meal, type Macros, type Target } from "@shared/nutrition-math";
import { api } from "./api";
import { OFF_FIELDS, toOffFood, type OffFood, type OffProduct } from "@shared/off";

export { MEALS, MEAL_LABEL, mealForHour, servingLabel, fmtQty, MACRO_PRESETS, presetOf, macroStatus } from "@shared/nutrition-math";
export { foodIcon, photosOf } from "@shared/food-look";
export type { MacroPreset, MacroKey } from "@shared/nutrition-math";
export type { Food, LogRow, Meal, Macros, Target, OffFood };

const FOOD_COLUMNS = "id, name, brand, serving_qty, serving_unit, serving_grams, kcal, protein_g, carbs_g, fat_g, fiber_g, source, use_count";
const LOG_COLUMNS = "id, eaten_on, meal, food_id, name, servings, kcal, protein_g, carbs_g, fat_g, photo_path, created_at";
const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function toFood(r: Record<string, unknown>): Food {
  return {
    id: r.id as string,
    name: r.name as string,
    brand: (r.brand as string | null) ?? null,
    serving_qty: Number(r.serving_qty),
    serving_unit: r.serving_unit as string,
    serving_grams: n(r.serving_grams),
    kcal: Number(r.kcal),
    protein_g: n(r.protein_g) ?? 0,
    carbs_g: n(r.carbs_g) ?? 0,
    fat_g: n(r.fat_g) ?? 0,
    fiber_g: n(r.fiber_g),
    source: r.source as Food["source"],
    use_count: Number(r.use_count ?? 0),
  };
}

function toLog(r: Record<string, unknown>): LogRow {
  return {
    id: r.id as string,
    eaten_on: r.eaten_on as string,
    meal: r.meal as Meal,
    food_id: (r.food_id as string | null) ?? null,
    name: r.name as string,
    servings: Number(r.servings),
    kcal: Number(r.kcal),
    protein_g: Number(r.protein_g),
    carbs_g: Number(r.carbs_g),
    fat_g: Number(r.fat_g),
    photo_path: (r.photo_path as string | null) ?? null,
    created_at: r.created_at as string,
  };
}

// budget is the website's: the target plus the day's Whoop workout calories when
// earn-back is on (budgetOn in nutrition-math). earned is null when it is off.
export type Day = { rows: LogRow[]; byMeal: Record<Meal, LogRow[]>; totals: Macros; target: Target | null; budget: { kcal: number | null; earned: number | null } };

export async function getDay(date: string): Promise<Day> {
  const db = supabase();
  const [logRes, tRes, wRes] = await Promise.all([
    db.from("food_log").select(LOG_COLUMNS).eq("eaten_on", date).order("created_at"),
    db.from("nutrition_targets").select("starts_on, kcal, protein_g, carbs_g, fat_g, earn_back_exercise").lte("starts_on", date).order("starts_on", { ascending: false }).limit(1).maybeSingle(),
    db.from("measurements").select("value, metrics!inner(slug)").eq("metrics.slug", "whoop_workout_kcal").eq("measured_on", date).limit(1),
  ]);
  if (logRes.error) throw new Error(logRes.error.message);
  const rows = (logRes.data ?? []).map(toLog);
  const byMeal = Object.fromEntries(MEALS.map((m) => [m, rows.filter((r) => r.meal === m)])) as Record<Meal, LogRow[]>;
  const t = tRes.data;
  const target = t ? { starts_on: t.starts_on, kcal: n(t.kcal), protein_g: n(t.protein_g), carbs_g: n(t.carbs_g), fat_g: n(t.fat_g), earn_back_exercise: !!t.earn_back_exercise } : null;
  const workout = (wRes.data ?? []).map((r) => ({ date, value: Number(r.value) })).filter((p) => Number.isFinite(p.value));
  const budget = target ? budgetOn([target], workout, date) : { kcal: null, earned: null };
  return { rows, byMeal, totals: sum(rows), target, budget };
}

export async function getLogRange(from: string, to: string): Promise<LogRow[]> {
  const { data, error } = await supabase().from("food_log").select(LOG_COLUMNS).gte("eaten_on", from).lte("eaten_on", to).order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map(toLog);
}

// Signed URLs for the rows' photos, by path. Each is kept for most of its hour,
// so the phone's image cache, which goes by URL, can reuse the download. A photo
// that can't be signed is left out: the log still shows, with icons.
const signed = new Map<string, { url: string; until: number }>();
export async function signPhotos(rows: LogRow[]): Promise<Map<string, string>> {
  const paths = [...new Set(rows.flatMap((r) => r.photo_path ?? []))];
  const now = Date.now();
  const need = paths.filter((p) => (signed.get(p)?.until ?? 0) < now);
  if (need.length) {
    const { data } = await supabase().storage.from("life-files").createSignedUrls(need, 3600);
    for (const x of data ?? []) if (x.path && x.signedUrl) signed.set(x.path, { url: x.signedUrl, until: now + 50 * 60 * 1000 });
  }
  return new Map(paths.flatMap((p) => { const x = signed.get(p); return x && x.until >= now ? [[p, x.url] as [string, string]] : []; }));
}

// Picks a macro split from today on, as the website's target form does: today's
// row keeps the calories and earn-back in effect and gets the preset's grams.
export async function setMacroPreset(today: string, current: Target, preset: MacroPreset): Promise<void> {
  if (!current.kcal) throw new Error("Set a calorie target first");
  const g = macroGrams(current.kcal, preset);
  const { error } = await supabase()
    .from("nutrition_targets")
    .upsert({ starts_on: today, kcal: current.kcal, ...g, mode: "fixed", earn_back_exercise: current.earn_back_exercise }, { onConflict: "owner_id,starts_on" });
  if (error) throw new Error(error.message);
}

export async function getAllFoods(): Promise<Food[]> {
  const { data, error } = await supabase().from("foods").select(FOOD_COLUMNS).order("name").limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toFood);
}

// Most recently logged foods, this meal first, no repeats.
export async function getRecent(meal: Meal, limit = 25): Promise<Food[]> {
  const db = supabase();
  const { data, error } = await db.from("food_log").select("food_id, meal").not("food_id", "is", null).order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const ids = [...new Set([...rows.filter((r) => r.meal === meal), ...rows].map((r) => r.food_id as string))].slice(0, limit);
  if (!ids.length) return [];
  const { data: foods, error: fErr } = await db.from("foods").select(FOOD_COLUMNS).in("id", ids);
  if (fErr) throw new Error(fErr.message);
  const byId = new Map((foods ?? []).map((f) => [f.id as string, toFood(f)]));
  return ids.map((id) => byId.get(id)).filter((f): f is Food => !!f);
}

// Lower-case, accents stripped, so "pho bo" finds "Phở bò" (as food-search.ts).
export function fold(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().trim();
}

export function searchLibrary(foods: Food[], q: string, limit = 25): Food[] {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return foods
    .filter((f) => {
      const hay = fold(`${f.name} ${f.brand ?? ""}`);
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => (fold(a.name).startsWith(words[0]) ? 0 : 1) - (fold(b.name).startsWith(words[0]) ? 0 : 1) || b.use_count - a.use_count)
    .slice(0, limit);
}

async function offJson(url: string): Promise<unknown | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "MyLifeApp/1.0" }, signal: ctrl.signal });
    clearTimeout(t);
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

// null when Open Food Facts could not be reached.
export async function searchOff(q: string, limit = 12): Promise<OffFood[] | null> {
  const query = q.trim().slice(0, 100);
  if (!query) return [];
  const json = (await offJson(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=${limit * 2}&fields=${OFF_FIELDS}`)) as { hits?: OffProduct[] } | null;
  if (!json) return null;
  const seen = new Set<string>();
  return (json.hits ?? []).map(toOffFood).filter((f): f is OffFood => !!f && !seen.has(f.code) && !!seen.add(f.code)).slice(0, limit);
}

export async function offProduct(code: string): Promise<OffFood | null> {
  if (!/^\d{4,14}$/.test(code)) return null;
  const json = (await offJson(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`)) as { product?: OffProduct } | null;
  return json?.product ? toOffFood({ ...json.product, code }) : null;
}

export async function foodByBarcode(code: string): Promise<Food | null> {
  const { data, error } = await supabase().from("foods").select(FOOD_COLUMNS).eq("barcode", code).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toFood(data) : null;
}

// Copies an Open Food Facts product into my library once; returns the library food.
export async function saveOffFood(f: OffFood): Promise<Food> {
  const db = supabase();
  const { data: existing } = await db.from("foods").select(FOOD_COLUMNS).eq("source", "off").eq("source_ref", f.code).maybeSingle();
  if (existing) return toFood(existing);
  const { data, error } = await db
    .from("foods")
    .insert({
      name: f.name, brand: f.brand, serving_qty: f.serving_qty, serving_unit: f.serving_unit, serving_grams: f.serving_grams,
      kcal: f.kcal, protein_g: f.protein_g, carbs_g: f.carbs_g, fat_g: f.fat_g, fiber_g: f.fiber_g, sugar_g: f.sugar_g, sodium_mg: f.sodium_mg,
      barcode: f.code, source: "off", source_ref: f.code,
    })
    .select(FOOD_COLUMNS)
    .single();
  if (error) throw new Error(error.message);
  return toFood(data);
}

export async function addManualFood(input: { name: string; serving_qty: number; serving_unit: string; kcal: number; protein_g: number; carbs_g: number; fat_g: number; barcode?: string | null }): Promise<Food> {
  const { data, error } = await supabase().from("foods").insert({ ...input, barcode: input.barcode || null, source: "manual" }).select(FOOD_COLUMNS).single();
  if (error) throw new Error(error.message);
  return toFood(data);
}

export async function logFood(food: Food, date: string, meal: Meal, servings: number): Promise<void> {
  const s = scale(food, servings);
  const { error } = await supabase()
    .from("food_log")
    .insert({ id: Crypto.randomUUID(), eaten_on: date, meal, food_id: food.id, name: food.name, servings, ...s, created_via: "mobile" });
  if (error) throw new Error(error.message);
}

export async function deleteLog(id: string): Promise<void> {
  const { error } = await supabase().from("food_log").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

// ===== Describe or photo =====

// Claude's guess at one food, for the whole portion (servings included).
export type Guess = Macros & { name: string; portion: string; match_food_id: string | null; servings: number; confidence: number; photo_path: string | null };
export type FoodRead = { items: Guess[]; note: string | null };

export const readFood = (input: { description: string } | { photos: string[] }) => api<FoodRead>("/api/life/nutrition/read", input);

// Logs the guesses I kept, as the website does (logPhotoItems): a matched one
// logs my library food; a new one joins my library first, one serving being the
// portion seen or described. Each keeps the photo that shows it. `per` is one serving's nutrients.
export async function logGuesses(picks: { name: string; portion: string; match_food_id: string | null; servings: number; photo_path: string | null; per: Macros }[], date: string, meal: Meal): Promise<void> {
  const db = supabase();
  const ids = picks.flatMap((p) => (p.match_food_id ? [p.match_food_id] : []));
  const { data, error } = ids.length ? await db.from("foods").select(FOOD_COLUMNS).in("id", ids) : { data: [], error: null };
  if (error) throw new Error(error.message);
  const mine = new Map((data ?? []).map((f) => [f.id as string, toFood(f)]));
  const r1 = (v: number) => Math.round(v * 10) / 10;
  const added: Record<string, unknown>[] = [];
  const rows = picks.map((p) => {
    const base = { id: Crypto.randomUUID(), eaten_on: date, meal, servings: p.servings, photo_path: p.photo_path, created_via: "mobile" };
    const food = p.match_food_id ? mine.get(p.match_food_id) : undefined;
    if (food) return { ...base, food_id: food.id, name: food.name, ...scale(food, p.servings) };
    const per = { kcal: r1(p.per.kcal), protein_g: r1(p.per.protein_g), carbs_g: r1(p.per.carbs_g), fat_g: r1(p.per.fat_g) };
    const id = Crypto.randomUUID();
    added.push({ id, name: p.name, serving_qty: 1, serving_unit: p.portion.trim().slice(0, 40) || "portion", ...per, source: p.photo_path ? "photo" : "manual" });
    return { ...base, food_id: id, name: p.name, ...scale({ ...per, fiber_g: null }, p.servings) };
  });
  if (added.length) {
    const { error: fErr } = await db.from("foods").insert(added);
    if (fErr) throw new Error(fErr.message);
  }
  const { error: lErr } = await db.from("food_log").insert(rows);
  if (lErr) {
    // So a second try doesn't leave the new foods in my library twice.
    if (added.length) await db.from("foods").delete().in("id", added.map((f) => f.id as string));
    throw new Error(lErr.message);
  }
}
