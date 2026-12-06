import Link from 'next/link';
import { servingLabel, type Food, type SavedMeal } from '@/lib/life/nutrition';
import type { OffFood } from '@/lib/life/food-search';
import { addOffFood, addUsdaFood } from '@/app/life/(app)/health/nutrition/actions';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// My foods: tapping one opens it with the servings stepper.
export function FoodList({ foods, hrefFor, empty }: { foods: Food[]; hrefFor: (f: Food) => string; empty: string }) {
  if (!foods.length) return <p className="life-nut-empty">{empty}</p>;
  return (
    <ul className="life-nut-foods">
      {foods.map((f) => (
        <li key={f.id}>
          <Link href={hrefFor(f)}>
            <span className="life-nut-food-name">
              {f.name}
              <small>{[f.brand, servingLabel(f), `${fmt(f.kcal)} kcal`].filter(Boolean).join(' · ')}</small>
            </span>
            <span className="life-nut-plus" aria-hidden>+</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// Open Food Facts or USDA results: picking one copies it into my library first.
export function OffList({ foods, meal, date, source = 'off' }: { foods: OffFood[]; meal: string; date: string; source?: 'off' | 'usda' }) {
  return (
    <ul className="life-nut-foods">
      {foods.map((f) => (
        <li key={f.code}>
          <form action={source === 'off' ? addOffFood : addUsdaFood}>
            <input type="hidden" name="code" value={f.code} />
            <input type="hidden" name="meal" value={meal} />
            <input type="hidden" name="date" value={date} />
            <button type="submit">
              <span className="life-nut-food-name">
                {f.name}
                <small>{[f.brand, `${f.serving_qty === 1 ? '1 ' : `${f.serving_qty} `}${f.serving_unit}`, `${fmt(f.kcal)} kcal`].filter(Boolean).join(' · ')}</small>
              </span>
              <span className="life-nut-plus" aria-hidden>+</span>
            </button>
          </form>
        </li>
      ))}
    </ul>
  );
}

// My saved meals: one tap logs every food in it.
export function SavedMealList({ meals, meal, date, logAction, deleteAction }: {
  meals: SavedMeal[];
  meal: string;
  date: string;
  logAction: (fd: FormData) => Promise<void>;
  deleteAction: (fd: FormData) => Promise<void>;
}) {
  if (!meals.length) return <p className="life-nut-empty">No saved meals yet. On the day view, open a meal and tap “Save as meal”.</p>;
  return (
    <ul className="life-nut-foods">
      {meals.map((m) => (
        <li key={m.id} className="life-nut-saved">
          <form action={logAction}>
            <input type="hidden" name="id" value={m.id} />
            <input type="hidden" name="meal" value={meal} />
            <input type="hidden" name="date" value={date} />
            <button type="submit">
              <span className="life-nut-food-name">
                {m.name}
                <small>{m.items.map((i) => (i.servings === 1 ? i.food.name : `${i.food.name} ×${i.servings}`)).join(', ')} · {fmt(m.totals.kcal)} kcal</small>
              </span>
              <span className="life-nut-plus" aria-hidden>+</span>
            </button>
          </form>
          <form action={deleteAction}>
            <input type="hidden" name="id" value={m.id} />
            <button type="submit" className="life-nut-saved-del" aria-label={`Delete saved meal ${m.name}`}>✕</button>
          </form>
        </li>
      ))}
    </ul>
  );
}
