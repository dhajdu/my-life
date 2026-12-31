'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireOwner } from '@/lib/life/auth';
import { isDateKey } from '@/lib/life/journal';
import { localToday, type Db } from '@/lib/life/metrics';
import { randomUUID } from 'node:crypto';
import { getAllFoods, getDay, getFood, getLog, getSavedMeals, adjustRow, applyDelta, habitFrom, isMeal, logValues, reserveRow, scale, toHabit, type FoodChange, type Habit, type Macros, type Meal } from '@/lib/life/nutrition';
import { guessFoods, type FoodImage, type FoodInput, type LoggedFood, type PhotoGuess } from '@/lib/life/food-photo';
import { getOpenFoodFactsProduct, getUsdaFood } from '@/lib/life/food-search';

const BASE = '/life/health/nutrition';

function str(fd: FormData, key: string, max = 200): string | null {
  const v = fd.get(key);
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, max) : null;
}

// A non-negative number, or null when blank. Accepts a comma as the decimal mark.
function n(fd: FormData, key: string, { min = 0, max = 100000 } = {}): number | null {
  const s = str(fd, key, 20);
  if (s === null) return null;
  const v = Number(s.replace(',', '.'));
  if (!Number.isFinite(v) || v < min || v > max) throw new Error(`Check the number for ${key.replace(/_/g, ' ')}`);
  return v;
}

function servingsOf(fd: FormData): number {
  const v = n(fd, 'servings', { min: 0.01, max: 50 });
  return v ?? 1;
}

function dayOf(fd: FormData): string {
  const d = str(fd, 'date', 10);
  return d && isDateKey(d) ? d : localToday();
}

function mealOf(fd: FormData): Meal {
  const m = str(fd, 'meal', 20);
  if (!isMeal(m)) throw new Error('Pick a meal');
  return m;
}

// A food's numbers for the log: the servings, less what I always change about
// it (or what I changed this time).
const logged = (food: Macros & { fiber_g?: number | null }, servings: number, habit: Habit | null) => ({ ...scale(food, servings), ...logValues(food, servings, habit) });

const todayHref = (date: string) => (date === localToday() ? BASE : `${BASE}?date=${date}`);

export async function logFood(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'food_id', 40);
  if (!id) throw new Error('Pick a food');
  const food = await getFood(supabase, id);
  if (!food) throw new Error('Food not found');
  const servings = servingsOf(fd);
  const date = dayOf(fd);
  const { error } = await supabase.from('food_log').insert({
    eaten_on: date,
    meal: mealOf(fd),
    food_id: food.id,
    name: food.name,
    ...logged(food, servings, fd.get('habit') === 'off' ? null : food.habit),
    created_via: 'web',
  });
  if (error) throw new Error(error.message);
  revalidatePath(BASE);
  redirect(todayHref(date));
}

// Copies an outside food (Open Food Facts or USDA) into my library once,
// then opens it for servings. Re-reads the food from the source by its id.
async function importFood(fd: FormData, source: 'off' | 'usda') {
  const { supabase } = await requireOwner();
  const code = str(fd, 'code', 20) ?? '';
  const date = dayOf(fd);
  const meal = mealOf(fd);
  const { data: existing } = await supabase.from('foods').select('id').eq('source', source).eq('source_ref', code).maybeSingle();
  let id = existing?.id as string | undefined;
  if (!id) {
    const p = source === 'off' ? await getOpenFoodFactsProduct(code) : await getUsdaFood(code);
    if (!p) throw new Error(`${source === 'off' ? 'Open Food Facts' : 'USDA'} did not return that food. Try again, or add it by hand.`);
    const { data, error } = await supabase
      .from('foods')
      .insert({
        name: p.name.slice(0, 200),
        brand: p.brand,
        serving_qty: p.serving_qty,
        serving_unit: p.serving_unit,
        serving_grams: p.serving_grams,
        kcal: p.kcal,
        protein_g: p.protein_g,
        carbs_g: p.carbs_g,
        fat_g: p.fat_g,
        fiber_g: p.fiber_g,
        sugar_g: p.sugar_g,
        sodium_mg: p.sodium_mg,
        barcode: source === 'off' ? p.code : null,
        source,
        source_ref: p.code,
      })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    id = data.id as string;
  }
  redirect(`${BASE}/add?meal=${meal}&date=${date}&food=${id}`);
}

export async function addOffFood(fd: FormData) {
  await importFood(fd, 'off');
}

export async function addUsdaFood(fd: FormData) {
  await importFood(fd, 'usda');
}

// A food typed in by hand: saved to my library and logged in one step.
export async function createFood(fd: FormData) {
  const { supabase } = await requireOwner();
  const name = str(fd, 'name');
  if (!name) throw new Error('Name the food');
  const kcal = n(fd, 'kcal', { max: 10000 });
  if (kcal === null) throw new Error('Enter the calories per serving');
  const date = dayOf(fd);
  const meal = mealOf(fd);
  const food = {
    name,
    brand: str(fd, 'brand'),
    serving_qty: n(fd, 'serving_qty', { min: 0.01, max: 10000 }) ?? 1,
    serving_unit: str(fd, 'serving_unit', 40) ?? 'serving',
    serving_grams: n(fd, 'serving_grams', { min: 0.01, max: 10000 }),
    kcal,
    protein_g: n(fd, 'protein_g', { max: 1000 }) ?? 0,
    carbs_g: n(fd, 'carbs_g', { max: 1000 }) ?? 0,
    fat_g: n(fd, 'fat_g', { max: 1000 }) ?? 0,
    fiber_g: n(fd, 'fiber_g', { max: 1000 }),
    source: 'manual' as const,
  };
  const { data, error } = await supabase.from('foods').insert(food).select('id').single();
  if (error) throw new Error(error.message);
  const servings = servingsOf(fd);
  const { error: logErr } = await supabase.from('food_log').insert({
    eaten_on: date,
    meal,
    food_id: data.id,
    name,
    servings,
    ...scale(food, servings),
    created_via: 'web',
  });
  if (logErr) throw new Error(logErr.message);
  revalidatePath(BASE);
  redirect(todayHref(date));
}

// Change servings or meal on a logged item. Nutrients follow the servings:
// from the food when it still exists, otherwise in proportion to the row. An
// adjusted row keeps its adjustment.
export async function updateLog(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'id', 40);
  const row = id ? await getLog(supabase, id) : null;
  if (!row) throw new Error('Log item not found');
  const servings = servingsOf(fd);
  const food = row.food_id ? await getFood(supabase, row.food_id) : null;
  const nutrients = { ...(food ? { fiber_g: scale(food, servings).fiber_g } : {}), ...reserveRow(row, servings, food) };
  const { error } = await supabase.from('food_log').update({ meal: mealOf(fd), ...nutrients }).eq('id', row.id);
  if (error) throw new Error(error.message);
  revalidatePath(BASE);
}

export async function deleteLog(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'id', 40);
  if (!id) return;
  const { error } = await supabase.from('food_log').delete().eq('id', id);
  if (error) throw new Error(error.message);
  revalidatePath(BASE);
}

// A fixed daily target, entered by me. It applies from today on; earlier
// days keep the target they had. Returns the outcome so the form can say
// what went wrong in place, rather than sending me to the error page.
export type TargetState = { ok: boolean; error: string | null };

export async function saveTarget(_prev: TargetState, fd: FormData): Promise<TargetState> {
  try {
    const { supabase } = await requireOwner();
    const kcal = n(fd, 'kcal', { min: 500, max: 10000 });
    if (kcal === null) return { ok: false, error: 'Enter a daily calorie target' };
    const row = {
      starts_on: localToday(),
      kcal: Math.round(kcal),
      protein_g: n(fd, 'protein_g', { max: 1000 }),
      carbs_g: n(fd, 'carbs_g', { max: 1000 }),
      fat_g: n(fd, 'fat_g', { max: 1000 }),
      mode: 'fixed',
      earn_back_exercise: fd.get('earn_back_exercise') === 'on',
    };
    const { error } = await supabase.from('nutrition_targets').upsert(row, { onConflict: 'owner_id,starts_on' });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error('saveTarget', e);
    return { ok: false, error: e instanceof Error ? e.message : 'Could not save the target. Try again.' };
  }
  revalidatePath(BASE);
  return { ok: true, error: null };
}

// ===== Saved meals =====

// Saves what I logged at one meal on one day as a named meal.
export async function saveMeal(fd: FormData) {
  const { supabase } = await requireOwner();
  const name = str(fd, 'name', 120);
  if (!name) throw new Error('Name the meal');
  const meal = mealOf(fd);
  const date = dayOf(fd);
  const { data: rows, error } = await supabase.from('food_log').select('food_id, servings').eq('eaten_on', date).eq('meal', meal).not('food_id', 'is', null).order('created_at');
  if (error) throw new Error(error.message);
  if (!rows?.length) throw new Error('Nothing logged at that meal to save');
  const { data: saved, error: mErr } = await supabase.from('meals_saved').insert({ name, meal }).select('id').single();
  if (mErr) throw new Error(mErr.message);
  const { error: iErr } = await supabase
    .from('meals_saved_items')
    .insert(rows.map((r, i) => ({ meal_saved_id: saved.id, food_id: r.food_id, servings: r.servings, sort_order: i })));
  if (iErr) throw new Error(iErr.message);
  revalidatePath(BASE);
}

// Logs every food in a saved meal, in one tap.
export async function logSavedMeal(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'id', 40);
  const date = dayOf(fd);
  const meal = mealOf(fd);
  const saved = id ? (await getSavedMeals(supabase)).find((m) => m.id === id) : null;
  if (!saved || !saved.items.length) throw new Error('Saved meal not found');
  const { error } = await supabase.from('food_log').insert(
    saved.items.map((i) => ({ eaten_on: date, meal, food_id: i.food.id, name: i.food.name, ...logged(i.food, i.servings, i.food.habit), created_via: 'web' }))
  );
  if (error) throw new Error(error.message);
  const { data: m } = await supabase.from('meals_saved').select('use_count').eq('id', saved.id).single();
  await supabase.from('meals_saved').update({ use_count: Number(m?.use_count ?? 0) + 1, last_used_at: new Date().toISOString() }).eq('id', saved.id);
  revalidatePath(BASE);
  redirect(todayHref(date));
}

export async function deleteSavedMeal(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'id', 40);
  if (!id) return;
  const { error } = await supabase.from('meals_saved').delete().eq('id', id);
  if (error) throw new Error(error.message);
  revalidatePath(`${BASE}/add`);
}

// ===== Photo log =====

const BUCKET = 'life-files';
const MEDIA = ['image/jpeg', 'image/png', 'image/webp'] as const;

// readId changes on every read, so the review list starts fresh each time.
// Each item carries the path of the photo that shows it (null when described).
// changes are edits to foods already logged for the meal (from a description
// sent with its meal and date), or to the guesses under review (sent as
// `guesses`), each with its numbers before and after.
export type PhotoState = { items: (PhotoGuess & { photo_path: string | null })[]; changes: FoodChange[]; note: string | null; error: string | null; readId: string | null };

const none = (error: string | null): PhotoState => ({ items: [], changes: [], note: null, error, readId: null });

// Reads what I ate from a description I typed, or else from up to
// 10 photos of one meal. Each food keeps the photo that shows it best; a photo
// that is only another view of the same food is not saved. With `adjust` on, the
// description is about food that's already there: the meal's, one entry's
// (`only`), or the guesses I'm still reviewing (`guesses`).
export async function readFood(_prev: PhotoState, fd: FormData): Promise<PhotoState> {
  const { supabase, user } = await requireOwner();
  const text = str(fd, 'description', 2000);
  const files = fd.getAll('photo').filter((f): f is File => f instanceof File && f.size > 0);
  let input: FoodInput;
  const images: FoodImage[] = [];
  if (text) {
    input = { text };
  } else {
    if (!files.length) return none('Describe what you ate, or take a photo');
    if (files.length > 10) return none('Choose up to 10 photos');
    for (const f of files) {
      const mediaType = MEDIA.find((t) => t === f.type);
      if (!mediaType) return none('Photos must be JPEG, PNG or WebP');
      if (f.size > 6 * 1024 * 1024) return none('That photo is too large');
      images.push({ base64: Buffer.from(await f.arrayBuffer()).toString('base64'), mediaType });
    }
    input = { images };
  }
  try {
    const library = await getAllFoods(supabase);
    // A description sent with its meal can change what's already logged there.
    const meal = str(fd, 'meal', 20);
    const date = str(fd, 'date', 10);
    const adjusting = fd.get('adjust') === 'on';
    const only = str(fd, 'only', 40);
    const guesses = text ? readGuesses(fd) : null;
    let there: (LoggedFood & { can_repeat: boolean })[] = guesses ?? [];
    if (text && !guesses && isMeal(meal) && date && isDateKey(date)) {
      const rows = (await getDay(supabase, date)).byMeal[meal].filter((r) => !only || r.id === only);
      there = rows.map((r) => ({ id: r.id, name: r.name, servings: r.servings, kcal: r.kcal, protein_g: r.protein_g, carbs_g: r.carbs_g, fat_g: r.fat_g, already: r.adjustment?.note ?? null, can_repeat: !!r.food_id }));
    }
    if (adjusting && !there.length) return none('There is no food here to adjust');
    const { items, changes: raw, note } = await guessFoods(input, library, there, adjusting);
    const byLog = new Map(there.map((l) => [l.id, l]));
    const changes: FoodChange[] = raw.flatMap((c) => {
      const l = byLog.get(c.log_id);
      if (!l || l.servings <= 0) return [];
      const from = { servings: l.servings, kcal: l.kcal, protein_g: l.protein_g, carbs_g: l.carbs_g, fat_g: l.fat_g };
      const servings = c.kind === 'whole' ? Math.round(l.servings * c.fraction * 100) / 100 : l.servings;
      const k = servings / l.servings;
      const to = c.kind === 'part' ? applyDelta(from, c.delta) : { kcal: l.kcal * k, protein_g: l.protein_g * k, carbs_g: l.carbs_g * k, fat_g: l.fat_g * k };
      const r1 = (v: number) => Math.round(v * 10) / 10;
      const now = { kcal: r1(to.kcal), protein_g: r1(to.protein_g), carbs_g: r1(to.carbs_g), fat_g: r1(to.fat_g) };
      if (servings === l.servings && now.kcal === l.kcal && now.protein_g === l.protein_g && now.carbs_g === l.carbs_g && now.fat_g === l.fat_g) return [];
      return [{ log_id: l.id, name: l.name, note: c.note, from, servings, ...now, can_repeat: l.can_repeat }];
    });
    // Matched items use my library's numbers, not Claude's estimate.
    const byId = new Map(library.map((x) => [x.id, x]));
    const paths = new Map<number, string>();
    await Promise.all(
      [...new Set(items.map((i) => i.photo))].filter((n) => n > 0).map(async (n) => {
        const { base64, mediaType } = images[n - 1];
        const path = `${user.id}/food/${randomUUID()}.${mediaType.split('/')[1].replace('jpeg', 'jpg')}`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, Buffer.from(base64, 'base64'), { contentType: mediaType });
        if (error) throw new Error(error.message);
        paths.set(n, path);
      })
    );
    const fixed = items.map((i) => {
      const food = i.match_food_id ? byId.get(i.match_food_id) : undefined;
      return { ...i, ...(food ? scale(food, i.servings) : {}), photo_path: paths.get(i.photo) ?? null };
    });
    return { items: fixed, changes, note, error: null, readId: randomUUID() };
  } catch (e) {
    console.error('readFood', e);
    const status = (e as { status?: number })?.status;
    return none(status === 401 ? 'Claude could not be reached through Vercel AI Gateway. Check the gateway credit.' : e instanceof Error && !status ? e.message : 'Could not read that. Try again.');
  }
}

// The guesses I'm reviewing, with their numbers as they stand, so a
// description can change them before anything is logged. Null when none came.
function readGuesses(fd: FormData): (LoggedFood & { can_repeat: boolean })[] | null {
  const s = fd.get('guesses');
  if (typeof s !== 'string' || !s) return null;
  const list = JSON.parse(s.slice(0, 20000)) as Record<string, unknown>[];
  const v = (x: unknown) => (Number.isFinite(Number(x)) ? Math.max(0, Number(x)) : 0);
  return (Array.isArray(list) ? list : []).slice(0, 30).map((g) => ({
    id: String(g.id ?? '').slice(0, 40), name: String(g.name ?? '').slice(0, 200), servings: v(g.servings) || 1,
    kcal: v(g.kcal), protein_g: v(g.protein_g), carbs_g: v(g.carbs_g), fat_g: v(g.fat_g),
    already: typeof g.already === 'string' ? g.already.slice(0, 80) : null, can_repeat: false,
  }));
}

// ===== Adjusting logged food in plain words =====

// Saves the changes I kept: each row takes its new numbers and remembers what
// it was, a removed one goes, and "every time" is kept on the food itself.
// `add` logs what else I had, in the same Save.
export async function saveChanges(changes: { log_id: string; note: string; servings: number; kcal: number; protein_g: number; carbs_g: number; fat_g: number; repeat: boolean }[], add?: { date: string; meal: string; items: PhotoPick[] }): Promise<{ error: string | null }> {
  try {
    const { supabase, user } = await requireOwner();
    const ok = (v: unknown, max: number) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
    for (const c of changes.slice(0, 30)) {
      if (!ok(c.servings, 1000) || !ok(c.kcal, 100000) || !ok(c.protein_g, 10000) || !ok(c.carbs_g, 10000) || !ok(c.fat_g, 10000)) return { error: 'Check the numbers' };
      const row = await getLog(supabase, String(c.log_id));
      if (!row) return { error: 'That food is no longer in the log. Reload the page.' };
      if (c.servings === 0) {
        const { error } = await supabase.from('food_log').delete().eq('id', row.id);
        if (error) throw new Error(error.message);
        continue;
      }
      const next = adjustRow(row, { ...c, note: String(c.note).slice(0, 80) || 'Adjusted' });
      const { error } = await supabase.from('food_log').update(next).eq('id', row.id);
      if (error) throw new Error(error.message);
      if (c.repeat && row.food_id && next.adjustment) {
        const { error: hErr } = await supabase.from('foods').update({ habit: habitFrom(next.adjustment, next) }).eq('id', row.food_id);
        if (hErr) throw new Error(hErr.message);
      }
    }
    if (add?.items.length) {
      if (!isDateKey(add.date) || !isMeal(add.meal)) return { error: 'Pick a meal' };
      await logPicks(supabase, user.id, add.date, add.meal, add.items);
    }
  } catch (e) {
    console.error('saveChanges', e);
    return { error: 'Could not save that. Try again.' };
  }
  revalidatePath(BASE);
  return { error: null };
}

// Puts an adjusted row back to the full portion.
export async function undoAdjustment(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'id', 40);
  const row = id ? await getLog(supabase, id) : null;
  if (!row?.adjustment) return;
  const { servings, kcal, protein_g, carbs_g, fat_g } = row.adjustment.base;
  const { error } = await supabase.from('food_log').update({ servings, kcal, protein_g, carbs_g, fat_g, adjustment: null }).eq('id', row.id);
  if (error) throw new Error(error.message);
  revalidatePath(BASE);
}

// Stops changing a food every time I log it. What's logged stays as it is.
export async function stopHabit(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'food_id', 40);
  if (!id) return;
  const { error } = await supabase.from('foods').update({ habit: null }).eq('id', id);
  if (error) throw new Error(error.message);
  revalidatePath(BASE, 'layout');
}

type PhotoPick = { adjust?: Habit | null; name: string; portion: string; match_food_id: string | null; servings: number; kcal: number; protein_g: number; carbs_g: number; fat_g: number; photo_path?: string | null };

// Logs the items I ticked. A matched item logs that library food; a new one
// is saved to my library first (one serving = the portion seen or described;
// source photo when it came from a photo, manual when I typed it).
export async function logPhotoItems(fd: FormData) {
  const { supabase, user } = await requireOwner();
  const date = dayOf(fd);
  const meal = mealOf(fd);
  let picks: PhotoPick[];
  try {
    picks = JSON.parse(String(fd.get('items') ?? '[]'));
  } catch {
    throw new Error('Could not read the items');
  }
  if (!Array.isArray(picks) || !picks.length) throw new Error('Tick at least one item');
  await logPicks(supabase, user.id, date, meal, picks);
  revalidatePath(BASE);
  redirect(todayHref(date));
}

async function logPicks(supabase: Db, ownerId: string, date: string, meal: Meal, picks: PhotoPick[]) {
  const clean = (v: unknown, max: number) => {
    const x = Number(v);
    if (!Number.isFinite(x) || x < 0 || x > max) throw new Error('Check the numbers');
    return Math.round(x * 10) / 10;
  };
  const rows = [];
  for (const p of picks.slice(0, 30)) {
    const servings = Math.max(0.25, clean(p.servings, 50));
    const photo_path = typeof p.photo_path === 'string' && p.photo_path.length <= 300 && p.photo_path.startsWith(`${ownerId}/food/`) ? p.photo_path : null;
    const adjust = toHabit(p.adjust);
    const base = { eaten_on: date, meal, photo_path, created_via: photo_path ? 'photo' : 'web' };
    const food = p.match_food_id ? await getFood(supabase, String(p.match_food_id)) : null;
    if (food) {
      rows.push({ ...base, food_id: food.id, name: food.name, ...logged(food, servings, adjust) });
      continue;
    }
    const name = String(p.name ?? '').trim().slice(0, 200) || 'Food';
    // Claude's estimate is for the whole portion seen; that becomes one serving.
    const per = { kcal: clean(p.kcal, 10000), protein_g: clean(p.protein_g, 1000), carbs_g: clean(p.carbs_g, 1000), fat_g: clean(p.fat_g, 1000) };
    const { data, error } = await supabase
      .from('foods')
      .insert({ name, serving_qty: 1, serving_unit: String(p.portion ?? '').trim().slice(0, 40) || 'portion', ...per, source: photo_path ? 'photo' : 'manual' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    rows.push({ ...base, food_id: data.id as string, name, ...logged({ ...per, fiber_g: null }, servings, adjust) });
  }
  const { error } = await supabase.from('food_log').insert(rows);
  if (error) throw new Error(error.message);
}
