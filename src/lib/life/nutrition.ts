import 'server-only';
import { getDailySeries, getMetrics, type Db, type DailyPoint } from './metrics';

// Nutrition: a food library (foods), a log of what I ate (food_log) and the
// daily target (nutrition_targets). A trigger on food_log writes each day's
// totals into measurements (kcal_in, protein_g, carbs_g, fat_g), so this file
// only reads and writes the three tables. Plan: docs/plans/nutrition-tracker.html.

export { MEALS, MEAL_LABEL, isMeal, mealForHour, scale, sum, servingLabel, fmtQty, targetOn, earnBack, budgetOn, rolling, MIN_ADAPTIVE_DAYS, adaptiveEstimate, MACRO_PRESETS, macroGrams, presetOf, macroStatus } from './shared/nutrition-math';
export { adjustRow, applyDelta, habitFrom, logValues, perServing, reserveRow, toAdjustment, toHabit } from './shared/food-adjust';
export type { Adjustment, FoodChange, Habit } from './shared/food-adjust';
export { foodIcon, photosOf } from './shared/food-look';
export type { MacroPreset, MacroKey } from './shared/nutrition-math';
export type { Meal, Macros, Food, LogRow, Target, Adaptive } from './shared/nutrition-math';
import { logValues, toAdjustment, toHabit } from './shared/food-adjust';
import { MEALS, sum, type Meal, type Macros, type Food, type LogRow, type Target } from './shared/nutrition-math';

export const FOOD_COLUMNS = 'id, name, brand, serving_qty, serving_unit, serving_grams, kcal, protein_g, carbs_g, fat_g, fiber_g, source, use_count, habit';
const TARGET_COLUMNS = 'starts_on, kcal, protein_g, carbs_g, fat_g, earn_back_exercise';
const LOG_COLUMNS = 'id, eaten_on, meal, food_id, name, servings, kcal, protein_g, carbs_g, fat_g, photo_path, created_at, adjustment, foods(habit)';

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

function toFood(r: Record<string, unknown>): Food {
  return {
    id: r.id as string,
    name: r.name as string,
    brand: (r.brand as string | null) ?? null,
    serving_qty: Number(r.serving_qty),
    serving_unit: r.serving_unit as string,
    serving_grams: num(r.serving_grams),
    kcal: Number(r.kcal),
    protein_g: num(r.protein_g) ?? 0,
    carbs_g: num(r.carbs_g) ?? 0,
    fat_g: num(r.fat_g) ?? 0,
    fiber_g: num(r.fiber_g),
    source: r.source as Food['source'],
    use_count: Number(r.use_count ?? 0),
    habit: toHabit(r.habit),
  };
}

function toTarget(t: Record<string, unknown>): Target {
  return { starts_on: t.starts_on as string, kcal: num(t.kcal), protein_g: num(t.protein_g), carbs_g: num(t.carbs_g), fat_g: num(t.fat_g), earn_back_exercise: !!t.earn_back_exercise };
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
    adjustment: toAdjustment(r.adjustment),
    habit: toHabit((r.foods as { habit?: unknown } | null)?.habit),
  };
}

export async function getFood(db: Db, id: string): Promise<Food | null> {
  const { data, error } = await db.from('foods').select(FOOD_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toFood(data) : null;
}

export async function getAllFoods(db: Db): Promise<Food[]> {
  const { data, error } = await db.from('foods').select(FOOD_COLUMNS).order('name').limit(5000);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toFood);
}

export type Day = { date: string; rows: LogRow[]; byMeal: Record<Meal, LogRow[]>; totals: Macros; target: Target | null };

export async function getDay(db: Db, date: string): Promise<Day> {
  const [logRes, targetRes] = await Promise.all([
    db.from('food_log').select(LOG_COLUMNS).eq('eaten_on', date).order('created_at'),
    db.from('nutrition_targets').select(TARGET_COLUMNS).lte('starts_on', date).order('starts_on', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (logRes.error) throw new Error(logRes.error.message);
  if (targetRes.error) throw new Error(targetRes.error.message);
  const rows = (logRes.data ?? []).map(toLog);
  const byMeal = Object.fromEntries(MEALS.map((m) => [m, rows.filter((r) => r.meal === m)])) as Record<Meal, LogRow[]>;
  const target = targetRes.data ? toTarget(targetRes.data) : null;
  return { date, rows, byMeal, totals: sum(rows), target };
}

export async function getLogRange(db: Db, from: string, to: string): Promise<LogRow[]> {
  const { data, error } = await db.from('food_log').select(LOG_COLUMNS).gte('eaten_on', from).lte('eaten_on', to).order('created_at');
  if (error) throw new Error(error.message);
  return (data ?? []).map(toLog);
}

// Signed URLs (an hour) for the rows' photos, by path. A photo that can't be
// signed is left out, and its foods show as if they had none.
export async function signPhotos(db: Db, rows: LogRow[]): Promise<Map<string, string>> {
  const paths = [...new Set(rows.flatMap((r) => r.photo_path ?? []))];
  if (!paths.length) return new Map();
  const { data, error } = await db.storage.from('life-files').createSignedUrls(paths, 3600);
  if (error) console.error('signPhotos', error.message);
  return new Map((data ?? []).flatMap((s) => (s.path && s.signedUrl ? [[s.path, s.signedUrl] as [string, string]] : [])));
}

// Foods I logged most recently, at this meal first, newest first, no repeats.
export async function getRecent(db: Db, meal: Meal, limit = 20): Promise<Food[]> {
  const { data, error } = await db.from('food_log').select('food_id, meal').not('food_id', 'is', null).order('created_at', { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  const rows = data ?? [];
  const ids = [...new Set([...rows.filter((r) => r.meal === meal), ...rows].map((r) => r.food_id as string))].slice(0, limit);
  if (!ids.length) return [];
  const { data: foods, error: fErr } = await db.from('foods').select(FOOD_COLUMNS).in('id', ids);
  if (fErr) throw new Error(fErr.message);
  const byId = new Map((foods ?? []).map((f) => [f.id as string, toFood(f)]));
  return ids.map((id) => byId.get(id)).filter((f): f is Food => !!f);
}

export async function getFrequent(db: Db, limit = 20): Promise<Food[]> {
  const { data, error } = await db.from('foods').select(FOOD_COLUMNS).gt('use_count', 0).order('use_count', { ascending: false }).order('last_used_at', { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []).map(toFood);
}

export async function getLog(db: Db, id: string): Promise<LogRow | null> {
  const { data, error } = await db.from('food_log').select(LOG_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toLog(data) : null;
}

export type SavedMeal = { id: string; name: string; meal: Meal | null; items: { food: Food; servings: number }[]; totals: Macros };

// My saved meals, the ones usually eaten at `meal` first, then most used.
export async function getSavedMeals(db: Db, meal?: Meal): Promise<SavedMeal[]> {
  const { data, error } = await db
    .from('meals_saved')
    .select(`id, name, meal, use_count, meals_saved_items(servings, sort_order, foods(${FOOD_COLUMNS}))`)
    .order('use_count', { ascending: false })
    .order('name');
  if (error) throw new Error(error.message);
  const meals = (data ?? []).map((m) => {
    const items = ((m.meals_saved_items ?? []) as unknown as { servings: number; sort_order: number; foods: Record<string, unknown> | null }[])
      .filter((i) => i.foods)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((i) => ({ food: toFood(i.foods!), servings: Number(i.servings) }));
    return { id: m.id as string, name: m.name as string, meal: (m.meal as Meal | null) ?? null, items, totals: sum(items.map((i) => logValues(i.food, i.servings, i.food.habit))) };
  });
  return meal ? [...meals.filter((m) => m.meal === meal), ...meals.filter((m) => m.meal !== meal)] : meals;
}

// ===== Insight (phase 3) =====

export const NUTRITION_SLUGS = { kcal: 'kcal_in', protein: 'protein_g', carbs: 'carbs_g', fat: 'fat_g' } as const;
// burn is Whoop's whole day (resting burn included), for the trend view only.
// workout is exercise only; earn-back reads it (workout-tracker phase 1 adds it).
const OTHER_SLUGS = { weight: 'weight_kg', burn: 'whoop_kcal', workout: 'whoop_workout_kcal', strain: 'whoop_strain' } as const;
type SeriesKey = keyof typeof NUTRITION_SLUGS | keyof typeof OTHER_SLUGS;
export type Series = Record<SeriesKey, DailyPoint[]>;

// Daily nutrition totals (from measurements) beside weight, Whoop burn,
// and strain, over a date range.
export async function getSeries(db: Db, from: string, to: string): Promise<Series> {
  const metrics = await getMetrics(db);
  const slugs = { ...NUTRITION_SLUGS, ...OTHER_SLUGS } as Record<SeriesKey, string>;
  const idOf = new Map(metrics.map((m) => [m.slug, m.id]));
  const ids = Object.values(slugs).map((s) => idOf.get(s)).filter((x): x is string => !!x);
  const series = await getDailySeries(db, ids, from, to);
  const out = {} as Series;
  for (const [k, slug] of Object.entries(slugs) as [SeriesKey, string][]) out[k] = series.get(idOf.get(slug) ?? '') ?? [];
  return out;
}

export async function getTargets(db: Db, to: string): Promise<Target[]> {
  const { data, error } = await db.from('nutrition_targets').select(TARGET_COLUMNS).lte('starts_on', to).order('starts_on');
  if (error) throw new Error(error.message);
  return (data ?? []).map(toTarget);
}
