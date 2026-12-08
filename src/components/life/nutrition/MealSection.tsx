import Link from 'next/link';
import { MEALS, MEAL_LABEL, fmtQty, foodIcon, photosOf, type LogRow, type Meal } from '@/lib/life/nutrition';
import { deleteLog, saveMeal, updateLog } from '@/app/life/(app)/health/nutrition/actions';
import { MealPhotos } from '@/components/life/nutrition/MealPhotos';
import { SaveButton } from '@/components/life/SaveButton';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// Wireframe A, below: one card per meal, topped by its photos when it has any
// (a banner). Tapping a row opens it to change
// servings, move it to another meal, or delete it.
export function MealSection({ meal, rows, photos, addHref, date }: { meal: Meal; rows: LogRow[]; photos: Map<string, string>; addHref: string; date: string }) {
  const total = rows.reduce((s, r) => s + r.kcal, 0);
  const shots = photosOf(rows).flatMap((p) => {
    const url = photos.get(p.path);
    return url ? [{ url, title: MEAL_LABEL[meal], foods: p.rows.map((r) => ({ name: r.name, kcal: r.kcal })) }] : [];
  });
  const add = <Link href={addHref} className="life-nut-add" aria-label={`Add food to ${MEAL_LABEL[meal]}`}>+ Add</Link>;
  return (
    <section className="life-card life-nut-meal" aria-label={MEAL_LABEL[meal]}>
      {shots.length > 0 ? (
        <MealPhotos shots={shots} banner={{ label: MEAL_LABEL[meal], kcal: total }} />
      ) : (
        <header className="life-nut-meal-head">
          <h2>
            {MEAL_LABEL[meal]} <span>{rows.length ? fmt(total) : '—'}</span>
          </h2>
          {add}
        </header>
      )}
      {rows.length > 0 && (
        <ul className="life-nut-rows">
          {rows.map((r) => (
            <li key={r.id}>
              <details className="life-nut-row">
                <summary>
                  <span className="life-nut-thumb" aria-hidden>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {r.photo_path && photos.has(r.photo_path) ? <img src={photos.get(r.photo_path)} alt="" loading="lazy" /> : foodIcon(r.name)}
                  </span>
                  <span className="life-nut-row-name">
                    {r.name}
                    {r.servings !== 1 && <small> ×{fmtQty(r.servings)}</small>}
                  </span>
                  <span className="life-nut-row-kcal">{fmt(r.kcal)}</span>
                </summary>
                <div className="life-nut-row-edit">
                  <p className="life-nut-row-macros">P {fmt(r.protein_g)} · C {fmt(r.carbs_g)} · F {fmt(r.fat_g)} g</p>
                  <form action={updateLog} className="life-nut-row-form">
                    <input type="hidden" name="id" value={r.id} />
                    <label>
                      Servings
                      <input type="number" name="servings" defaultValue={r.servings} step="0.25" min="0.25" max="50" inputMode="decimal" required />
                    </label>
                    <label>
                      Meal
                      <select name="meal" defaultValue={r.meal}>
                        {MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}
                      </select>
                    </label>
                    <SaveButton className="life-btn is-primary">Save</SaveButton>
                  </form>
                  <form action={deleteLog}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="life-btn life-nut-delete">Delete</button>
                  </form>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {shots.length > 0 && add}
      {rows.some((r) => r.food_id) && (
        <details className="life-nut-savemeal">
          <summary>Save as meal</summary>
          <form action={saveMeal} className="life-nut-row-form">
            <input type="hidden" name="meal" value={meal} />
            <input type="hidden" name="date" value={date} />
            <label>
              Name
              <input name="name" required maxLength={120} placeholder={`My usual ${MEAL_LABEL[meal].toLowerCase()}`} className="life-nut-savemeal-name" />
            </label>
            <SaveButton className="life-btn is-primary">Save</SaveButton>
          </form>
        </details>
      )}
    </section>
  );
}
