'use client';

import { useActionState, useState, useTransition } from 'react';
import { useFormStatus } from 'react-dom';
import { useRouter } from 'next/navigation';
import { logPhotoItems, readFood, type PhotoState } from '@/app/life/(app)/health/nutrition/actions';
import { Changes } from '@/components/life/nutrition/AdjustFood';
import { applyDelta, type FoodChange, type Habit } from '@/lib/life/shared/food-adjust';
import type { Macros } from '@/lib/life/shared/nutrition-math';

type Item = PhotoState['items'][number];
type Guess = Item & { on: boolean; per: Macros };

// A guess ready to edit: `per` is one full serving, before any adjustment.
const open = (i: Item): Guess => ({ ...i, on: true, per: { kcal: i.kcal / i.servings, protein_g: i.protein_g / i.servings, carbs_g: i.carbs_g / i.servings, fat_g: i.fat_g / i.servings } });

// Claude's change to a guess: untick it, change its servings, or take off part.
function applyChange(x: Guess, c: FoodChange): Guess {
  if (c.servings === 0) return { ...x, on: false };
  if (c.servings !== c.from.servings) return { ...x, servings: c.servings };
  const d = (k: keyof Macros) => c[k] / x.servings - x.per[k];
  return { ...x, adjust: { note: c.note, delta: { kcal: d('kcal'), protein_g: d('protein_g'), carbs_g: d('carbs_g'), fat_g: d('fat_g') } } };
}
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// Phone photos are large; shrink to 1280 px JPEG before upload so Claude
// reads it quickly and the upload is small.
async function shrink(file: File): Promise<File> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.7));
    return blob ? new File([blob], 'food.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

function ReadButton({ what }: { what: 'text' | 'photo' }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="life-btn is-primary life-nut-pick-add" disabled={pending}>
      {pending ? 'Reading…' : what === 'text' ? 'Work it out' : 'Read photos'}
    </button>
  );
}

const macros = (i: { per: Macros; servings: number; adjust: Habit | null }) => {
  const full = { kcal: i.per.kcal * i.servings, protein_g: i.per.protein_g * i.servings, carbs_g: i.per.carbs_g * i.servings, fat_g: i.per.fat_g * i.servings };
  return i.adjust ? applyDelta(full, i.adjust.delta, i.servings) : full;
};

// The foods Claude listed, to fix and add. "Anything different?" changes the
// ones I mention and leaves the rest, and my own edits, alone.
function Review({ state, meal, date }: { state: PhotoState; meal: string; date: string }) {
  const [items, setItems] = useState(state.items.map(open));
  const [text, setText] = useState('');
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [reading, startRead] = useTransition();
  const on = items.filter((i) => i.on);
  const total = on.reduce((s, i) => s + macros(i).kcal, 0);
  const adjust = () => {
    if (!text.trim() || reading) return;
    const fd = new FormData();
    fd.set('description', text.trim());
    fd.set('adjust', 'on');
    fd.set('guesses', JSON.stringify(items.flatMap((i, k) => (i.on ? [{ id: `g${k}`, name: i.name, servings: i.servings, ...macros(i), already: i.adjust?.note ?? null }] : []))));
    startRead(async () => {
      try {
        const r = await readFood({ items: [], changes: [], note: null, error: null, readId: null }, fd);
        if (r.error) return setSaid({ text: r.error, error: true });
        const by = new Map(r.changes.map((c) => [c.log_id, c]));
        setItems((xs) => [
          ...xs.map((x, k) => {
            const c = by.get(`g${k}`);
            return c ? applyChange(x, c) : x;
          }),
          ...r.items.map(open),
        ]);
        setSaid(r.note || (!r.changes.length && !r.items.length) ? { text: r.note ?? 'Nothing to change.', error: false } : null);
        if (r.changes.length || r.items.length) setText('');
      } catch {
        setSaid({ text: 'Could not reach the server. Try again.', error: true });
      }
    });
  };
  const setServings = (k: number, v: number) => setItems((xs) => xs.map((x, j) => (j === k ? { ...x, servings: v } : x)));
  // Sends one serving's nutrients with the servings chosen. For a new food,
  // one serving is the portion Claude saw; a matched food uses my library.
  const picks = on.map((i): Item => ({ ...i, ...i.per }));

  return (
    <form action={logPhotoItems} className="life-card life-nut-review">
      <input type="hidden" name="meal" value={meal} />
      <input type="hidden" name="date" value={date} />
      <input type="hidden" name="items" value={JSON.stringify(picks)} />
      <p className="life-nut-note">Claude&apos;s guesses. Untick what&apos;s wrong and fix portions before adding.</p>
      <ul className="life-nut-guesses">
        {items.map((i, k) => (
          <li key={k} className={i.on ? '' : 'is-off'}>
            <label className="life-nut-guess-main">
              <input type="checkbox" checked={i.on} onChange={(e) => setItems((xs) => xs.map((x, j) => (j === k ? { ...x, on: e.target.checked } : x)))} />
              <span className="life-nut-food-name">
                {i.name}
                <small>{[i.portion, i.match_food_id ? 'from my foods' : 'new food', i.confidence < 0.6 ? 'unsure' : null].filter(Boolean).join(' · ')}</small>
              </span>
              <span className="life-nut-row-kcal">{i.adjust && <s>{fmt(i.per.kcal * i.servings)}</s>} {fmt(macros(i).kcal)}</span>
            </label>
            {i.adjust && i.on && (
              <p className="life-nut-adjusted">{i.adjust.note}<button type="button" onClick={() => setItems((xs) => xs.map((x, j) => (j === k ? { ...x, adjust: null } : x)))}>Undo<span className="sr-only"> for {i.name}</span></button></p>
            )}
            {i.on && (
              <div className="life-nut-guess-edit">
                <span>Servings<br />P {fmt(macros(i).protein_g)} · C {fmt(macros(i).carbs_g)} · F {fmt(macros(i).fat_g)} g</span>
                <div className="life-nut-stepper">
                  <button type="button" onClick={() => setServings(k, Math.max(0.25, i.servings - 0.5))} aria-label={`Less ${i.name}`}>−</button>
                  <input type="number" value={i.servings} min="0.01" step="any" inputMode="decimal" aria-label={`Servings of ${i.name}`}
                    onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0) setServings(k, v); }} />
                  <button type="button" onClick={() => setServings(k, i.servings + 0.5)} aria-label={`More ${i.name}`}>+</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {state.note && <p className="life-nut-note">{state.note}</p>}
      <div className="life-nut-different">
        <label>
          Anything different?
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="only half the rice" autoComplete="off"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); adjust(); } }} />
        </label>
        <button type="button" className="life-btn" disabled={!text.trim() || reading} onClick={adjust}>{reading ? 'Reading…' : 'Adjust'}</button>
      </div>
      {said && <p className={said.error ? 'life-nut-error' : 'life-nut-note'} role={said.error ? 'alert' : 'status'}>{said.text}</p>}
      <button type="submit" className="life-btn is-primary life-nut-pick-add" disabled={!on.length}>
        Add {on.length} item{on.length === 1 ? '' : 's'} · {fmt(total)} kcal
      </button>
    </form>
  );
}

// Wireframe C: describe what I ate or add photos of it, Claude lists the foods
// with portions, I confirm. A description wins when both are given.
// Describing a change to food already logged for the meal proposes that instead.
export function PhotoLog({ meal, date, back }: { meal: string; date: string; back: string }) {
  const router = useRouter();
  const [state, formAction] = useActionState(readFood, { items: [], changes: [], note: null, error: null, readId: null });
  const [preview, setPreview] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState('');

  return (
    <div className="space-y-3">
      <form
        action={async (fd) => {
          fd.delete('photo');
          files.forEach((f) => fd.append('photo', f));
          await formAction(fd);
        }}
        className="life-card life-nut-photo"
      >
        <input type="hidden" name="meal" value={meal} />
        <input type="hidden" name="date" value={date} />
        <label className="life-nut-describe">
          Describe what you ate
          <textarea name="description" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)}
            placeholder="½ sandwich on white bread, 3 slices of salami, 1 slice American and 1 slice Edam cheese, a thin spread of mayo and mustard" />
        </label>
        <p className="life-nut-or">or</p>
        <label className="life-nut-photo-pick">
          {/* Local blob previews, not served images. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview.length ? preview.map((u, k) => <img key={u} src={u} alt={`Meal photo ${k + 1}`} />) : <span>📷 Take or choose photos (up to 10)</span>}
          <input type="file" name="photo" accept="image/*" multiple
            onChange={async (e) => {
              const picked = [...(e.target.files ?? [])].slice(0, 10);
              if (!picked.length) return;
              const small = await Promise.all(picked.map(shrink));
              setFiles(small);
              setPreview(small.map((f) => URL.createObjectURL(f)));
            }} />
        </label>
        {(text.trim() || files.length > 0) && <ReadButton what={text.trim() ? 'text' : 'photo'} />}
        {state.error && <p className="life-nut-error" role="alert">{state.error}</p>}
      </form>
      {state.changes.length > 0 && (
        <div className="life-card">
          <Changes key={state.readId} state={state} meal={meal} date={date} done={() => router.push(back)} />
        </div>
      )}
      {state.items.length > 0 && !state.changes.length && <Review key={state.readId} state={state} meal={meal} date={date} />}
      {state.readId && !state.items.length && !state.changes.length && !state.error && <p className="life-nut-empty">{state.note ?? 'No food found.'}</p>}
    </div>
  );
}
