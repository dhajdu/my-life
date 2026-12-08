'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import type { PhotoState } from '@/app/life/(app)/health/nutrition/actions';

type Item = PhotoState['items'][number];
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

function Review({ state, meal, date, logAction }: { state: PhotoState; meal: string; date: string; logAction: (fd: FormData) => Promise<void> }) {
  const [items, setItems] = useState(state.items.map((i) => ({ ...i, on: true, per: { kcal: i.kcal / i.servings, protein_g: i.protein_g / i.servings, carbs_g: i.carbs_g / i.servings, fat_g: i.fat_g / i.servings } })));
  const on = items.filter((i) => i.on);
  const total = on.reduce((s, i) => s + i.per.kcal * i.servings, 0);
  const setServings = (k: number, v: number) => setItems((xs) => xs.map((x, j) => (j === k ? { ...x, servings: v } : x)));
  // Sends one serving's nutrients with the servings chosen. For a new food,
  // one serving is the portion Claude saw; a matched food uses my library.
  const picks = on.map((i): Item => ({ ...i, ...i.per }));

  return (
    <form action={logAction} className="life-card life-nut-review">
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
              <span className="life-nut-row-kcal">{fmt(i.per.kcal * i.servings)}</span>
            </label>
            {i.on && (
              <div className="life-nut-guess-edit">
                <span>Servings<br />P {fmt(i.per.protein_g * i.servings)} · C {fmt(i.per.carbs_g * i.servings)} · F {fmt(i.per.fat_g * i.servings)} g</span>
                <div className="life-nut-stepper">
                  <button type="button" onClick={() => setServings(k, Math.max(0.25, i.servings - 0.5))} aria-label={`Less ${i.name}`}>−</button>
                  <input type="number" value={i.servings} min="0.25" step="0.25" inputMode="decimal" aria-label={`Servings of ${i.name}`}
                    onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && v > 0) setServings(k, v); }} />
                  <button type="button" onClick={() => setServings(k, i.servings + 0.5)} aria-label={`More ${i.name}`}>+</button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {state.note && <p className="life-nut-note">{state.note}</p>}
      <button type="submit" className="life-btn is-primary life-nut-pick-add" disabled={!on.length}>
        Add {on.length} item{on.length === 1 ? '' : 's'} · {fmt(total)} kcal
      </button>
    </form>
  );
}

// Wireframe C: describe what I ate or add photos of it, Claude lists the foods
// with portions, I confirm. A description wins when both are given.
export function PhotoLog({ readAction, logAction, meal, date }: {
  readAction: (prev: PhotoState, fd: FormData) => Promise<PhotoState>;
  logAction: (fd: FormData) => Promise<void>;
  meal: string;
  date: string;
}) {
  const [state, formAction] = useActionState(readAction, { items: [], note: null, error: null, readId: null });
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
      {state.items.length > 0 && <Review key={state.readId} state={state} meal={meal} date={date} logAction={logAction} />}
      {state.readId && !state.items.length && !state.error && <p className="life-nut-empty">{state.note ?? 'No food found.'}</p>}
    </div>
  );
}
