'use client';

import { useActionState } from 'react';
import { saveTarget, type TargetState } from '@/app/life/(app)/health/nutrition/actions';
import type { Target } from '@/lib/life/nutrition';

// A fixed daily target that I type in. Blank until I do; it applies from
// today, and earlier days keep whatever target they had. Any whole number
// is accepted, and a failed save says why under the button.
export function TargetForm({ target, open }: { target: Target | null; open: boolean }) {
  const [state, action, pending] = useActionState<TargetState, FormData>(saveTarget, { ok: false, error: null });
  return (
    <details id="target" className="life-card life-nut-target" open={open || !!state.error}>
      <summary>
        Daily target
        <span>{target?.kcal ? `${Math.round(target.kcal).toLocaleString('en-US')} kcal from ${target.starts_on}` : 'Not set'}</span>
      </summary>
      <form action={action} noValidate className="life-nut-target-form">
        <label>
          Calories <small>kcal</small>
          <input type="number" name="kcal" required min="500" max="10000" step="1" inputMode="numeric" defaultValue={target?.kcal ?? ''} />
        </label>
        <label>
          Protein <small>g</small>
          <input type="number" name="protein_g" min="0" max="1000" step="any" inputMode="decimal" defaultValue={target?.protein_g ?? ''} />
        </label>
        <label>
          Carbs <small>g</small>
          <input type="number" name="carbs_g" min="0" max="1000" step="any" inputMode="decimal" defaultValue={target?.carbs_g ?? ''} />
        </label>
        <label>
          Fat <small>g</small>
          <input type="number" name="fat_g" min="0" max="1000" step="any" inputMode="decimal" defaultValue={target?.fat_g ?? ''} />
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
      <p className="life-nut-note">Applies from today. Calories 500 to 10,000; macro targets are optional. Earn-back adds the calories your Whoop workouts burned that day (workouts only, not resting burn).</p>
    </details>
  );
}
