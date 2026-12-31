import type { Food, LogRow, Macros } from './nutrition-math';

// Adjusting a food in plain words ("I only ate half the rice"), shared by the
// website and the iPhone app. Claude only says what to take off or add; the
// arithmetic is here. Plan: docs/plans/adjust-food-with-ai.html.

// On a logged row: what changed, and the row as it was before (for Undo).
export type Adjustment = { note: string; base: Macros & { servings: number } };

// On a food in my library: what to change every time I log it, per serving.
export type Habit = { note: string; delta: Macros };

// A change Claude proposes to a food, with its numbers before and after.
// servings 0 removes it. note says what's different from the full portion.
export type FoodChange = Macros & {
  log_id: string;
  name: string;
  note: string;
  servings: number;
  from: Macros & { servings: number };
  can_repeat: boolean; // it's a food in my library, so it can be done every time
};

const KEYS = ['kcal', 'protein_g', 'carbs_g', 'fat_g'] as const;
const r1 = (n: number) => Math.round(n * 10) / 10;
const each = (f: (k: (typeof KEYS)[number]) => number): Macros => ({ kcal: f('kcal'), protein_g: f('protein_g'), carbs_g: f('carbs_g'), fat_g: f('fat_g') });
const same = (a: Macros, b: Macros) => KEYS.every((k) => Math.abs(a[k] - b[k]) < 0.05);

// Takes a part off (or adds one to) a food's numbers, never below zero.
export function applyDelta(m: Macros, delta: Macros, times = 1): Macros {
  return each((k) => r1(Math.max(0, m[k] + delta[k] * times)));
}

const finite = (o: unknown): o is Macros => !!o && typeof o === 'object' && KEYS.every((k) => Number.isFinite((o as Record<string, unknown>)[k]));

// Stored JSON, read back safely: anything malformed counts as none.
export function toAdjustment(v: unknown): Adjustment | null {
  const a = v as Adjustment | null;
  return a && typeof a.note === 'string' && finite(a.base) && a.base.servings > 0 ? a : null;
}
export function toHabit(v: unknown): Habit | null {
  const h = v as Habit | null;
  return h && typeof h.note === 'string' && finite(h.delta) ? { note: h.note.slice(0, 120), delta: each((k) => h.delta[k]) } : null;
}

// What to store when I log `servings` of a food: its numbers, less whatever I
// always change about it. Pass null for `habit` to log it as it comes.
export function logValues(food: Macros, servings: number, habit: Habit | null): Macros & { servings: number; adjustment: Adjustment | null } {
  const full = each((k) => r1(food[k] * servings));
  if (!habit) return { ...full, servings, adjustment: null };
  const now = applyDelta(full, habit.delta, servings);
  return { ...now, servings, adjustment: same(now, full) ? null : { note: habit.note, base: { ...full, servings } } };
}

type RowNumbers = Pick<LogRow, 'servings' | 'adjustment'> & Macros;
const numbers = (r: RowNumbers) => ({ ...each((k) => r[k]), servings: r.servings });

// The row after a change. The first "before" is kept through later changes, so
// Undo always goes back to the full portion.
export function adjustRow(row: RowNumbers, to: Macros & { servings: number; note: string }): Macros & { servings: number; adjustment: Adjustment | null } {
  const base = row.adjustment?.base ?? numbers(row);
  const now = { ...each((k) => r1(to[k])), servings: to.servings };
  return { ...now, adjustment: same(now, base) && now.servings === base.servings ? null : { note: to.note, base } };
}

// The row with new servings. An adjusted row scales as it stands, and so does
// what Undo goes back to; otherwise the food's own numbers are used.
export function reserveRow(row: RowNumbers, servings: number, food: Macros | null): Macros & { servings: number; adjustment: Adjustment | null } {
  const k = servings / row.servings;
  const adj = row.adjustment;
  if (!adj) return { ...(food ? each((m) => r1(food[m] * servings)) : each((m) => r1(row[m] * k))), servings, adjustment: null };
  return { ...each((m) => r1(row[m] * k)), servings, adjustment: { note: adj.note, base: { ...each((m) => r1(adj.base[m] * k)), servings: adj.base.servings * k } } };
}

// The change on a row, as something to repeat: per serving of the full portion.
export function habitFrom(a: Adjustment, now: Macros): Habit {
  return { note: a.note, delta: each((k) => Math.round(((now[k] - a.base[k]) / a.base.servings) * 100) / 100) };
}

// A food's numbers for one serving with its habit applied, for previews.
export const perServing = (food: Pick<Food, 'habit'> & Macros, habit = food.habit): Macros => (habit ? applyDelta(food, habit.delta) : each((k) => food[k]));
