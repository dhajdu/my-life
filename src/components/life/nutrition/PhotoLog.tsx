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
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'food.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file;
  }
}

function ReadButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="life-btn is-primary life-nut-pick-add" disabled={pending}>
      {pending ? 'Reading the photo…' : 'Read photo'}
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
      <input type="hidden" name="photo_path" value={state.photoPath ?? ''} />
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
                <span>Servings</span>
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

// Wireframe C: take a photo, Claude lists what it sees, I confirm.
export function PhotoLog({ readAction, logAction, meal, date }: {
  readAction: (prev: PhotoState, fd: FormData) => Promise<PhotoState>;
  logAction: (fd: FormData) => Promise<void>;
  meal: string;
  date: string;
}) {
  const [state, formAction] = useActionState(readAction, { items: [], note: null, photoPath: null, error: null });
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);

  return (
    <div className="space-y-3">
      <form
        action={async (fd) => {
          if (file) fd.set('photo', file);
          await formAction(fd);
        }}
        className="life-card life-nut-photo"
      >
        <label className="life-nut-photo-pick">
          {/* A local blob preview, not a served image. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="The meal photo" /> : <span>📷 Take or choose a photo</span>}
          <input type="file" name="photo" accept="image/*" capture="environment"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const small = await shrink(f);
              setFile(small);
              setPreview(URL.createObjectURL(small));
            }} />
        </label>
        {file && <ReadButton />}
        {state.error && <p className="life-nut-error" role="alert">{state.error}</p>}
      </form>
      {state.items.length > 0 && <Review key={state.photoPath} state={state} meal={meal} date={date} logAction={logAction} />}
      {state.photoPath && !state.items.length && !state.error && <p className="life-nut-empty">{state.note ?? 'No food found in that photo.'}</p>}
    </div>
  );
}
