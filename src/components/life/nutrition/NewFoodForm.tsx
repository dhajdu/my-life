import { createFood } from '@/app/life/(app)/health/nutrition/actions';
import { SaveButton } from '@/components/life/SaveButton';

// Manual entry: a food that isn't in my library or Open Food Facts. Saved to
// the library (nutrients per serving) and logged in one step.
export function NewFoodForm({ meal, date, name }: { meal: string; date: string; name?: string }) {
  return (
    <form action={createFood} className="life-card life-nut-new">
      <input type="hidden" name="meal" value={meal} />
      <input type="hidden" name="date" value={date} />
      <label className="is-wide">
        Name
        <input name="name" required maxLength={200} defaultValue={name} placeholder="e.g. Bánh bao" />
      </label>
      <label className="is-wide">
        Brand or place <small>optional</small>
        <input name="brand" maxLength={200} />
      </label>
      <label>
        Serving
        <input type="number" name="serving_qty" defaultValue={1} min="0.01" step="any" inputMode="decimal" />
      </label>
      <label>
        Unit
        <input name="serving_unit" defaultValue="serving" maxLength={40} placeholder="bowl, g, piece" />
      </label>
      <label>
        Grams <small>optional</small>
        <input type="number" name="serving_grams" min="0" step="any" inputMode="decimal" />
      </label>
      <label>
        Calories <small>kcal</small>
        <input type="number" name="kcal" required min="0" step="any" inputMode="decimal" />
      </label>
      <label>
        Protein <small>g</small>
        <input type="number" name="protein_g" min="0" step="any" inputMode="decimal" />
      </label>
      <label>
        Carbs <small>g</small>
        <input type="number" name="carbs_g" min="0" step="any" inputMode="decimal" />
      </label>
      <label>
        Fat <small>g</small>
        <input type="number" name="fat_g" min="0" step="any" inputMode="decimal" />
      </label>
      <label>
        Fibre <small>g, optional</small>
        <input type="number" name="fiber_g" min="0" step="any" inputMode="decimal" />
      </label>
      <label>
        Servings eaten
        <input type="number" name="servings" defaultValue={1} min="0.25" max="50" step="0.25" inputMode="decimal" />
      </label>
      <div className="is-wide">
        <SaveButton className="life-btn is-primary">Save and add</SaveButton>
      </div>
    </form>
  );
}
