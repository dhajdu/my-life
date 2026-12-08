'use client';

import { useActionState, useState } from 'react';
import { saveTarget, type TargetState } from '@/app/life/(app)/health/nutrition/actions';
import type { Target } from '@/lib/life/nutrition';
import { MACRO_PRESETS, macroGrams, presetOf, type MacroPreset } from '@/lib/life/shared/nutrition-math';

const str = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));

// A fixed daily target that I type in. Blank until I do; it applies from
// today, and earlier days keep whatever target they had. Any whole number
// is accepted, and a failed save says why under the button.
export function TargetForm({ target, open }: { target: Target | null; open: boolean }) {
  const [state, action, pending] = useActionState<TargetState, FormData>(saveTarget, { ok: false, error: null });
  // A preset fills the grams from the calories; typing a gram by hand makes it custom.
  const [kcal, setKcal] = useState(str(target?.kcal));
  const [preset, setPreset] = useState<MacroPreset | null>(presetOf(target));
  const [g, setG] = useState({ protein_g: str(target?.protein_g), carbs_g: str(target?.carbs_g), fat_g: str(target?.fat_g) });
  const pick = (key: MacroPreset, k = kcal) => {
    setPreset(key);
    const n = Number(k);
    if (n >= 500) {
      const m = macroGrams(n, key);
      setG({ protein_g: String(m.protein_g), carbs_g: String(m.carbs_g), fat_g: String(m.fat_g) });
    }
  };
  const gram = (key: keyof typeof g) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setPreset(null);
    setG({ ...g, [key]: e.target.value });
  };
  return (
    <details id="target" className="life-card life-nut-target" open={open || !!state.error}>
      <summary>
        Daily target
        <span>
          {target?.kcal ? `${Math.round(target.kcal).toLocaleString('en-US')} kcal from ${target.starts_on}` : 'Not set'}
          {presetOf(target) ? ` · ${MACRO_PRESETS.find((p) => p.key === presetOf(target))!.label}` : ''}
        </span>
      </summary>
      <form action={action} noValidate className="life-nut-target-form">
        <label>
          Calories <small>kcal</small>
          <input type="number" name="kcal" required min="500" max="10000" step="1" inputMode="numeric" value={kcal} onChange={(e) => { setKcal(e.target.value); if (preset) pick(preset, e.target.value); }} />
        </label>
        <div className="life-nut-presets" role="radiogroup" aria-label="Macro split">
          {MACRO_PRESETS.map((p) => (
            <button key={p.key} type="button" role="radio" aria-checked={preset === p.key} className={`life-nut-preset${preset === p.key ? ' is-on' : ''}`} onClick={() => pick(p.key)}>
              <b>{p.label}</b>
              <small>{Math.round(p.protein * 100)} / {Math.round(p.carbs * 100)} / {Math.round(p.fat * 100)} · {p.note}</small>
            </button>
          ))}
        </div>
        <label>
          Protein <small>g</small>
          <input type="number" name="protein_g" min="0" max="1000" step="any" inputMode="decimal" value={g.protein_g} onChange={gram('protein_g')} />
        </label>
        <label>
          Carbs <small>g</small>
          <input type="number" name="carbs_g" min="0" max="1000" step="any" inputMode="decimal" value={g.carbs_g} onChange={gram('carbs_g')} />
        </label>
        <label>
          Fat <small>g</small>
          <input type="number" name="fat_g" min="0" max="1000" step="any" inputMode="decimal" value={g.fat_g} onChange={gram('fat_g')} />
        </label>
        <label className="life-nut-check">
          <input type="checkbox" name="earn_back_exercise" defaultChecked={target?.earn_back_exercise ?? false} />
          Add workout calories from Whoop to the day&rsquo;s budget
        </label>
        <button type="submit" disabled={pending} className={`life-btn is-primary${state.ok && !pending ? ' is-saved' : ''}`} aria-live="polite">
          {pending ? 'Saving…' : state.ok ? 'Saved ✓' : 'Save target'}
        </button>
      </form>
      {state.error && !pending && (
        <p className="life-nut-error" role="alert">
          {state.error}
        </p>
      )}
      <p className="life-nut-note">Applies from today. Calories 500 to 10,000. Pick a split to fill the macro grams from the calories (protein / carbs / fat as shares of calories), or type your own; macro targets are optional. Earn-back adds the calories your Whoop workouts burned that day (workouts only, not resting burn).</p>
    </details>
  );
}
