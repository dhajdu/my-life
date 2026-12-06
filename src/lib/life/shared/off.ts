// Open Food Facts product -> a foods row, with no server imports. Shared by
// the website (food-search.ts) and the iPhone app (mobile/).

export type OffFood = {
  code: string;
  name: string;
  brand: string | null;
  serving_qty: number;
  serving_unit: string;
  serving_grams: number | null;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number | null;
  sugar_g: number | null;
  sodium_mg: number | null;
};

export const OFF_FIELDS = 'code,product_name,brands,serving_quantity,serving_size,nutriments';

export type OffProduct = {
  code?: string;
  product_name?: string;
  brands?: string | string[];
  serving_quantity?: number | string;
  nutriments?: Record<string, number | string | undefined>;
};

const r1 = (n: number) => Math.round(n * 10) / 10;

// Per serving when Open Food Facts knows the serving size, else per 100 g.
export function toOffFood(p: OffProduct): OffFood | null {
  const n = p.nutriments ?? {};
  const per100 = (k: string) => (n[`${k}_100g`] === undefined ? null : Number(n[`${k}_100g`]));
  const kcal100 = per100('energy-kcal');
  const name = p.product_name?.trim();
  if (!p.code || !name || kcal100 === null || !Number.isFinite(kcal100)) return null;
  const grams = Number(p.serving_quantity);
  const hasServing = Number.isFinite(grams) && grams > 0;
  const g = hasServing ? grams : 100;
  const f = g / 100;
  const at = (k: string) => {
    const v = per100(k);
    return v === null || !Number.isFinite(v) ? null : r1(v * f);
  };
  const brandRaw = Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0];
  const brand = brandRaw?.replace(/^[a-z]{2}:/, '').trim() || null;
  const sodium = at('sodium');
  return {
    code: p.code,
    name,
    brand,
    serving_qty: hasServing ? 1 : 100,
    serving_unit: hasServing ? `serving (${r1(g)} g)` : 'g',
    serving_grams: r1(g),
    kcal: r1(kcal100 * f),
    protein_g: at('proteins') ?? 0,
    carbs_g: at('carbohydrates') ?? 0,
    fat_g: at('fat') ?? 0,
    fiber_g: at('fiber'),
    sugar_g: at('sugars'),
    sodium_mg: sodium === null ? null : Math.round(sodium * 1000),
  };
}
