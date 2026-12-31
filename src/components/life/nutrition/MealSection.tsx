import Link from 'next/link';
import { MEALS, MEAL_LABEL, fmtQty, foodIcon, photosOf, type LogRow, type Meal } from '@/lib/life/nutrition';
import { deleteLog, saveMeal, stopHabit, undoAdjustment, updateLog } from '@/app/life/(app)/health/nutrition/actions';
import { AdjustFood } from '@/components/life/nutrition/AdjustFood';
import { MealPhotos } from '@/components/life/nutrition/MealPhotos';
import { SaveButton } from '@/components/life/SaveButton';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// Wireframe A, below: one card per meal, topped by its photos when it has any
// (docs/plans/food-photos-mockup.html, Banner). Tapping a row opens it to change
// servings, move it to another meal, adjust it in plain words, or delete it.
// Adjust beside + Add is for the whole meal.
export function MealSection({ meal, rows, photos, addHref, date }: { meal: Meal; rows: LogRow[]; photos: Map<string, string>; addHref: string; date: string }) {
  const total = rows.reduce((s, r) => s + r.kcal, 0);
  const shots = photosOf(rows).flatMap((p) => {
    const url = photos.get(p.path);
    return url ? [{ url, title: MEAL_LABEL[meal], foods: p.rows.map((r) => ({ name: r.name, kcal: r.kcal })) }] : [];
  });
  const add = <Link href={addHref} className="life-nut-add" aria-label={`Add food to ${MEAL_LABEL[meal]}`}>+ Add</Link>;
  const title = (
    <h2>
      {MEAL_LABEL[meal]} <span>{rows.length ? fmt(total) : '—'}</span>
    </h2>
  );
  return (
    <section className="life-card life-nut-meal" aria-label={MEAL_LABEL[meal]}>
      {shots.length > 0 ? (
        <MealPhotos shots={shots} banner={{ label: MEAL_LABEL[meal], kcal: total }} />
      ) : (
        rows.length > 0 ? <AdjustFood meal={meal} date={date} head={title} add={add} /> : <header className="life-nut-meal-head">{title}{add}</header>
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
                    {r.adjustment && <small className="life-nut-row-note">{r.adjustment.note}</small>}
                  </span>
                  <span className="life-nut-row-kcal">{fmt(r.kcal)}</span>
                </summary>
                <div className="life-nut-row-edit">
                  <p className="life-nut-row-macros">P {fmt(r.protein_g)} · C {fmt(r.carbs_g)} · F {fmt(r.fat_g)} g</p>
                  <form action={updateLog} className="life-nut-row-form">
                    <input type="hidden" name="id" value={r.id} />
                    <label>
                      Servings
                      <input type="number" name="servings" defaultValue={r.servings} step="any" min="0.01" max="50" inputMode="decimal" required />
                    </label>
                    <label>
                      Meal
                      <select name="meal" defaultValue={r.meal}>
                        {MEALS.map((m) => <option key={m} value={m}>{MEAL_LABEL[m]}</option>)}
                      </select>
                    </label>
                    <SaveButton className="life-btn is-primary">Save</SaveButton>
                  </form>
                  {r.adjustment && (
                    <form action={undoAdjustment}>
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" className="life-btn">Undo adjustment</button>
                    </form>
                  )}
                  <form action={deleteLog}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="life-btn life-nut-delete">Delete</button>
                  </form>
                  <AdjustFood meal={meal} date={date} only={{ id: r.id, name: r.name }} />
                  {r.habit && r.food_id && (
                    <form action={stopHabit} className="life-nut-habit">
                      <input type="hidden" name="food_id" value={r.food_id} />
                      Every time you log this: {r.habit.note}. <button type="submit">Stop doing this</button>
                    </form>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
      {shots.length > 0 && <AdjustFood meal={meal} date={date} add={add} />}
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
