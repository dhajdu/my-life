// Nutrition types and maths with no server imports, shared by the website
// (src/lib/life/nutrition.ts re-exports them) and the iPhone app (mobile/).

import type { Adjustment, Habit } from './food-adjust';

export const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type Meal = (typeof MEALS)[number];
export const MEAL_LABEL: Record<Meal, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };

export function isMeal(s: unknown): s is Meal {
  return typeof s === 'string' && (MEALS as readonly string[]).includes(s);
}

// A sensible default meal for the hour (local time), used when none is given.
export function mealForHour(h: number): Meal {
  return h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 17 ? 'snack' : 'dinner';
}

export type Macros = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };

export type Food = Macros & {
  id: string;
  name: string;
  brand: string | null;
  serving_qty: number;
  serving_unit: string;
  serving_grams: number | null;
  fiber_g: number | null;
  source: 'off' | 'usda' | 'manual' | 'photo';
  use_count: number;
  habit: Habit | null; // changed every time I log it
};

export type LogRow = Macros & {
  id: string;
  eaten_on: string;
  meal: Meal;
  food_id: string | null;
  name: string;
  servings: number;
  photo_path: string | null;
  created_at: string;
  adjustment: Adjustment | null; // what I changed about it, and what it was
  habit: Habit | null; // its food's, when I change it every time
};

export type Target = { starts_on: string; kcal: number | null; protein_g: number | null; carbs_g: number | null; fat_g: number | null; earn_back_exercise: boolean };

const r1 = (n: number) => Math.round(n * 10) / 10;

// Nutrients for `servings` of a food, rounded to 0.1.
export function scale(food: Macros & { fiber_g?: number | null }, servings: number) {
  return {
    kcal: r1(food.kcal * servings),
    protein_g: r1(food.protein_g * servings),
    carbs_g: r1(food.carbs_g * servings),
    fat_g: r1(food.fat_g * servings),
    fiber_g: food.fiber_g == null ? null : r1(food.fiber_g * servings),
  };
}

export function sum(rows: Macros[]): Macros {
  return rows.reduce(
    (t, r) => ({ kcal: t.kcal + r.kcal, protein_g: t.protein_g + r.protein_g, carbs_g: t.carbs_g + r.carbs_g, fat_g: t.fat_g + r.fat_g }),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 }
  );
}

// "1 bowl", "100 g", "2 × 1 roll".
export function servingLabel(food: Pick<Food, 'serving_qty' | 'serving_unit'>, servings = 1): string {
  const one = `${fmtQty(food.serving_qty)} ${food.serving_unit}`;
  return servings === 1 ? one : `${fmtQty(servings)} × ${one}`;
}

export function fmtQty(n: number): string {
  const whole = Math.floor(n);
  const frac = n - whole;
  const f = Math.abs(frac - 0.5) < 0.01 ? '½' : Math.abs(frac - 0.25) < 0.01 ? '¼' : Math.abs(frac - 0.75) < 0.01 ? '¾' : null;
  if (f) return whole ? `${whole}${f}` : f;
  return String(Math.round(n * 100) / 100);
}

// ===== Insight (phase 3): budget, earn-back, trend maths =====

export type DailyPoint = { date: string; value: number };

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// The target in effect on a day: the latest one starting on or before it.
export function targetOn(targets: Target[], date: string): Target | null {
  let t: Target | null = null;
  for (const x of targets) if (x.starts_on <= date) t = x;
  return t;
}

// Exercise earn-back (decision 3): the calories my Whoop workouts burned that
// day. Workouts only, never Whoop's day total: resting burn is already in the
// target. No workout reading counts as 0.
export function earnBack(workout: DailyPoint[], date: string): number {
  return Math.max(0, Math.round(workout.find((p) => p.date === date)?.value ?? 0));
}

// The day's budget: the target, plus earn-back when that's switched on.
export function budgetOn(targets: Target[], workout: DailyPoint[], date: string): { kcal: number | null; earned: number | null } {
  const t = targetOn(targets, date);
  if (!t?.kcal) return { kcal: null, earned: null };
  const earned = t.earn_back_exercise ? earnBack(workout, date) : null;
  return { kcal: t.kcal + (earned ?? 0), earned };
}

// Average of the days that have a value in the trailing `n` days ending on each day.
export function rolling(points: DailyPoint[], n = 7): DailyPoint[] {
  return points.map((p) => {
    const win = points.filter((q) => q.date <= p.date && q.date > addDays(p.date, -n));
    return { date: p.date, value: win.reduce((s, q) => s + q.value, 0) / win.length };
  });
}

export const MIN_ADAPTIVE_DAYS = 21;

export type Adaptive = { from: string; to: string; loggedDays: number; avgIn: number; kgPerWeek: number; burn: number } | { from: string; to: string; loggedDays: number; need: string };

// Adaptive estimate: over the last `days`, average logged intake against the
// weight trend (least-squares slope) gives my real daily burn:
// burn = intake − (kg per day × 7,700 kcal per kg). Needs 21 logged days and
// weigh-ins at least two weeks apart.
export function adaptiveEstimate(kcal: DailyPoint[], weight: DailyPoint[], to: string, days = 60): Adaptive {
  const from = addDays(to, -days + 1);
  const logged = kcal.filter((p) => p.date >= from && p.date <= to && p.value > 0);
  const w = weight.filter((p) => p.date >= from && p.date <= to);
  if (logged.length < MIN_ADAPTIVE_DAYS) return { from, to, loggedDays: logged.length, need: `${MIN_ADAPTIVE_DAYS - logged.length} more logged days` };
  const t = w.map((p) => (Date.parse(`${p.date}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
  if (w.length < 4 || Math.max(...t) - Math.min(...t) < 14) return { from, to, loggedDays: logged.length, need: 'weigh-ins at least two weeks apart' };
  const mt = t.reduce((a, b) => a + b, 0) / t.length;
  const mw = w.reduce((a, p) => a + p.value, 0) / w.length;
  const slope = t.reduce((a, x, i) => a + (x - mt) * (w[i].value - mw), 0) / t.reduce((a, x) => a + (x - mt) ** 2, 0);
  const avgIn = logged.reduce((a, p) => a + p.value, 0) / logged.length;
  return { from, to, loggedDays: logged.length, avgIn: Math.round(avgIn), kgPerWeek: Math.round(slope * 7 * 100) / 100, burn: Math.round(avgIn - slope * 7700) };
}

// ===== Macro presets =====

// Three ways to split the calorie target into protein, carbs and fat, as shares
// of the target's calories (4 kcal per gram of protein or carbs, 9 per gram of fat).
// Grams come from the target alone: workout earn-back raises the calorie budget,
// not the macro goals.
export const MACRO_PRESETS = [
  { key: 'high_protein', label: 'High protein', note: 'Losing fat, keeping muscle', protein: 0.4, carbs: 0.3, fat: 0.3 },
  { key: 'balanced', label: 'Balanced', note: 'Maintenance, more carbs for sport', protein: 0.3, carbs: 0.4, fat: 0.3 },
  { key: 'low_carb', label: 'Low carb', note: 'Eggs, cheese and butter days', protein: 0.35, carbs: 0.1, fat: 0.55 },
] as const;
export type MacroPreset = (typeof MACRO_PRESETS)[number]['key'];

export function macroGrams(kcal: number, preset: MacroPreset): { protein_g: number; carbs_g: number; fat_g: number } {
  const p = MACRO_PRESETS.find((x) => x.key === preset) ?? MACRO_PRESETS[0];
  return { protein_g: Math.round((kcal * p.protein) / 4), carbs_g: Math.round((kcal * p.carbs) / 4), fat_g: Math.round((kcal * p.fat) / 9) };
}

// The preset a target's grams match, or null when they were typed by hand.
export function presetOf(t: Pick<Target, 'kcal' | 'protein_g' | 'carbs_g' | 'fat_g'> | null): MacroPreset | null {
  if (!t?.kcal) return null;
  for (const p of MACRO_PRESETS) {
    const g = macroGrams(t.kcal, p.key);
    if (Math.abs((t.protein_g ?? -9) - g.protein_g) <= 1 && Math.abs((t.carbs_g ?? -9) - g.carbs_g) <= 1 && Math.abs((t.fat_g ?? -9) - g.fat_g) <= 1) return p.key;
  }
  return null;
}

// How a macro stands against its goal. Protein is a floor to reach ("met");
// carbs and fat are ceilings ("over" once past them).
export type MacroKey = 'protein_g' | 'carbs_g' | 'fat_g';
export function macroStatus(key: MacroKey, v: number, goal: number | null): 'none' | 'met' | 'over' | 'under' {
  if (!goal) return 'none';
  if (key === 'protein_g') return v >= goal ? 'met' : 'under';
  return v > goal ? 'over' : 'under';
}
