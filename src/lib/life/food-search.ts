import 'server-only';
import { getAllFoods, type Food } from './nutrition';
import type { Db } from './metrics';

// Food search: my own library first, then Open Food Facts (free, no key).
// A food picked from Open Food Facts is copied into foods once, so the log
// never depends on the outside API.

// Lower-case, accents stripped, so "pho bo" finds "Phở bò".
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().trim();
}

export async function searchLibrary(db: Db, q: string, limit = 20): Promise<Food[]> {
  const words = fold(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const foods = await getAllFoods(db);
  return foods
    .map((f) => {
      const hay = fold(`${f.name} ${f.brand ?? ''}`);
      if (!words.every((w) => hay.includes(w))) return null;
      // Names that start with the query, then most used.
      return { f, rank: (fold(f.name).startsWith(words[0]) ? 0 : 1) * 1e6 - f.use_count };
    })
    .filter((x): x is { f: Food; rank: number } => !!x)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map((x) => x.f);
}

export type { OffFood } from './shared/off';
import { OFF_FIELDS, toOffFood, type OffFood, type OffProduct } from './shared/off';

const UA = 'LifeNutrition/1.0';
const r1 = (n: number) => Math.round(n * 10) / 10;

async function offFetch(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' }, signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// Returns null when Open Food Facts could not be reached, so the page can say so.
export async function searchOpenFoodFacts(q: string, limit = 12): Promise<OffFood[] | null> {
  const query = q.trim().slice(0, 100);
  if (!query) return [];
  const url = `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}&page_size=${limit * 2}&fields=${OFF_FIELDS}`;
  const json = (await offFetch(url)) as { hits?: OffProduct[] } | null;
  if (!json) return null;
  const seen = new Set<string>();
  return (json.hits ?? [])
    .map(toOffFood)
    .filter((f): f is OffFood => !!f && !seen.has(f.code) && !!seen.add(f.code))
    .slice(0, limit);
}

export async function getOpenFoodFactsProduct(code: string): Promise<OffFood | null> {
  if (!/^\d{4,14}$/.test(code)) return null;
  const json = (await offFetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${OFF_FIELDS}`)) as { product?: OffProduct } | null;
  return json?.product ? toOffFood({ ...json.product, code }) : null;
}

// USDA FoodData Central: generic whole foods (egg, rice, chicken breast).
// Foundation and SR Legacy foods, nutrients per 100 g. FDC_API_KEY from
// api.data.gov; without one the shared DEMO_KEY works at a low rate limit.
type FdcFood = { fdcId?: number; description?: string; foodNutrients?: { nutrientNumber?: string; number?: string; value?: number; amount?: number; nutrient?: { number?: string } }[] };

function fdcKey(): string {
  return process.env.FDC_API_KEY || 'DEMO_KEY';
}

function toUsdaFood(f: FdcFood): OffFood | null {
  if (!f.fdcId || !f.description) return null;
  const by = new Map<string, number>();
  for (const n of f.foodNutrients ?? []) {
    const num = n.nutrientNumber ?? n.number ?? n.nutrient?.number;
    const v = n.value ?? n.amount;
    if (num && typeof v === 'number' && Number.isFinite(v)) by.set(num, v);
  }
  const kcal = by.get('208') ?? by.get('957') ?? by.get('958');
  if (kcal === undefined) return null;
  const g = (k: string) => (by.has(k) ? r1(by.get(k)!) : null);
  // "Egg, whole, cooked, fried" reads better as sentence case.
  const name = f.description.charAt(0) + f.description.slice(1).toLowerCase();
  return {
    code: String(f.fdcId),
    name: name.slice(0, 200),
    brand: null,
    serving_qty: 100,
    serving_unit: 'g',
    serving_grams: 100,
    kcal: r1(kcal),
    protein_g: g('203') ?? 0,
    carbs_g: g('205') ?? 0,
    fat_g: g('204') ?? 0,
    fiber_g: g('291'),
    sugar_g: g('269'),
    sodium_mg: by.has('307') ? Math.round(by.get('307')!) : null,
  };
}

async function fdcFetch(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(6000), next: { revalidate: 86400 } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// Returns null when USDA could not be reached (or the key is rate-limited).
export async function searchUsda(q: string, limit = 8): Promise<OffFood[] | null> {
  const query = q.trim().slice(0, 100);
  if (!query) return [];
  const url = `https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(fdcKey())}&query=${encodeURIComponent(query)}&dataType=${encodeURIComponent('Foundation,SR Legacy')}&pageSize=${limit}`;
  const json = (await fdcFetch(url)) as { foods?: FdcFood[] } | null;
  if (!json) return null;
  return (json.foods ?? []).map(toUsdaFood).filter((f): f is OffFood => !!f);
}

export async function getUsdaFood(fdcId: string): Promise<OffFood | null> {
  if (!/^\d{1,10}$/.test(fdcId)) return null;
  const json = (await fdcFetch(`https://api.nal.usda.gov/fdc/v1/food/${fdcId}?api_key=${encodeURIComponent(fdcKey())}`)) as FdcFood | null;
  return json ? toUsdaFood(json) : null;
}
