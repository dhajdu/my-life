'use client';

import { useState } from 'react';
import { perServing, type Habit } from '@/lib/life/shared/food-adjust';
import { SaveButton } from '@/components/life/SaveButton';

type Per = { kcal: number; protein_g: number; carbs_g: number; fat_g: number };

const QUICK = [0.5, 1, 1.5, 2];
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const qty = (n: number) => (n === 0.5 ? '½' : n === 1.5 ? '1½' : String(n));

// Wireframe B, bottom: the servings stepper with live calories and macros.
// Submits food_id, servings, meal and date to the logFood action.
// A food I always change starts changed; unticking logs the full portion this once.
export function ServingsPicker({ action, foodId, meal, date, food, serving }: {
  action: (fd: FormData) => Promise<void>;
  foodId: string;
  meal: string;
  date: string;
  food: Per & { habit: Habit | null };
  serving: string;
}) {
  const [servings, setServings] = useState(1);
  const [usual, setUsual] = useState(true);
  const per = perServing(food, usual ? food.habit : null);
  const step = (d: number) => setServings((s) => Math.max(0.25, Math.round((s + d) * 4) / 4));
  return (
    <form action={action} className="life-nut-pick">
      <input type="hidden" name="food_id" value={foodId} />
      <input type="hidden" name="meal" value={meal} />
      <input type="hidden" name="date" value={date} />
      <div className="life-nut-pick-row">
        <span className="life-nut-pick-k">Servings <small>({serving})</small></span>
        <div className="life-nut-stepper">
          <button type="button" onClick={() => step(-0.5)} aria-label="Fewer servings">−</button>
          <input type="number" name="servings" value={servings} min="0.25" max="50" step="0.25" inputMode="decimal" aria-label="Servings"
            onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0) setServings(v); }} />
          <button type="button" onClick={() => step(0.5)} aria-label="More servings">+</button>
        </div>
      </div>
      <div className="life-nut-quick" role="group" aria-label="Quick servings">
        {QUICK.map((q) => (
          <button key={q} type="button" aria-pressed={servings === q} onClick={() => setServings(q)}>{qty(q)}</button>
        ))}
      </div>
      {food.habit && (
        <label className="life-nut-repeat">
          <input type="checkbox" checked={usual} onChange={(e) => setUsual(e.target.checked)} />
          {food.habit.note}, as you always do
        </label>
      )}
      {food.habit && !usual && <input type="hidden" name="habit" value="off" />}
      <p className="life-nut-pick-sum">
        <b>{fmt(per.kcal * servings)} kcal</b> · P {fmt(per.protein_g * servings)} · C {fmt(per.carbs_g * servings)} · F {fmt(per.fat_g * servings)}
      </p>
      <SaveButton className="life-btn is-primary life-nut-pick-add">Add</SaveButton>
    </form>
  );
}
