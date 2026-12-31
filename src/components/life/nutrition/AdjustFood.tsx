'use client';

import { useId, useState, useTransition, type ReactNode } from 'react';
import { readFood, saveChanges, type PhotoState } from '@/app/life/(app)/health/nutrition/actions';
import { applyDelta } from '@/lib/life/shared/food-adjust';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const EMPTY: PhotoState = { items: [], changes: [], note: null, error: null, readId: null };
const CHIPS = ['Half the rice', 'No rice', 'Ate half of it'];

// Adjust: say in plain words what was different about a logged meal, or about
// one food in it (`only`), check the new numbers, then save
// (docs/plans/adjust-food-with-ai.html). `head` and `add` sit on the button's line.
export function AdjustFood({ meal, date, only, head, add }: { meal: string; date: string; only?: { id: string; name: string }; head?: ReactNode; add?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const button = (
    <button type="button" className={only ? 'life-btn' : 'life-nut-adjust-open'} aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
      Adjust
    </button>
  );
  return (
    <>
      {only ? button : (
        <header className="life-nut-meal-head">
          {head}
          <span className="life-nut-meal-acts">{button}{add}</span>
        </header>
      )}
      <div id={panel} className="life-nut-adjust-slot" hidden={!open}>{open && <Panel meal={meal} date={date} only={only} done={() => setOpen(false)} />}</div>
    </>
  );
}

function Panel({ meal, date, only, done }: { meal: string; date: string; only?: { id: string; name: string }; done: () => void }) {
  const [text, setText] = useState('');
  const [state, setState] = useState(EMPTY);
  const [reading, startRead] = useTransition();

  const read = () => {
    if (!text.trim() || reading) return;
    const fd = new FormData();
    fd.set('description', text.trim());
    fd.set('meal', meal);
    fd.set('date', date);
    fd.set('adjust', 'on');
    if (only) fd.set('only', only.id);
    startRead(async () => {
      try {
        setState(await readFood(EMPTY, fd));
      } catch {
        setState({ ...EMPTY, error: 'Could not reach the server. Try again.' });
      }
    });
  };

  return (
    <div className="life-nut-adjust">
      <form onSubmit={(e) => { e.preventDefault(); read(); }}>
        <label>
          What was different{only ? ` about ${only.name}` : ''}?
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={500} placeholder="I only ate half the rice" autoFocus autoComplete="off" />
        </label>
        <button type="submit" className="life-btn is-primary" disabled={!text.trim() || reading}>{reading ? 'Reading…' : 'Work it out'}</button>
      </form>
      <div className="life-nut-adjust-chips">
        {CHIPS.map((c) => <button key={c} type="button" onClick={() => setText(c)}>{c}</button>)}
      </div>
      {state.error && <p className="life-nut-error" role="alert">{state.error}</p>}
      {!reading && state.readId && !state.changes.length && !state.items.length && <p className="life-nut-note" role="status">{state.note ?? 'Nothing to change.'}</p>}
      {!reading && (state.changes.length > 0 || state.items.length > 0) && <Changes key={state.readId} state={state} meal={meal} date={date} done={done} />}
    </div>
  );
}

// The changes Claude proposes, before and after, and anything extra I said I
// had. Nothing is saved until Save.
export function Changes({ state, meal, date, done }: { state: PhotoState; meal: string; date: string; done: () => void }) {
  const [extra, setExtra] = useState(state.items.map((i) => ({ ...i, on: true })));
  const [rows, setRows] = useState(state.changes.map((c) => ({ ...c, on: true, repeat: false })));
  const [saving, startSave] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const set = (k: number, x: { on?: boolean; repeat?: boolean }) => setRows((xs) => xs.map((r, j) => (j === k ? { ...r, ...x } : r)));
  const keep = rows.filter((r) => r.on);
  const add = extra.filter((i) => i.on);
  const one = (v: number, i: PhotoState['items'][number]) => v / i.servings;
  const save = () =>
    startSave(async () => {
      try {
        const r = await saveChanges(keep.map(({ log_id, note: n, servings, kcal, protein_g, carbs_g, fat_g, repeat }) => ({ log_id, note: n, servings, kcal, protein_g, carbs_g, fat_g, repeat })),
          { meal, date, items: add.map((i) => ({ ...i, kcal: one(i.kcal, i), protein_g: one(i.protein_g, i), carbs_g: one(i.carbs_g, i), fat_g: one(i.fat_g, i) })) });
        if (r.error) setError(r.error);
        else done();
      } catch {
        setError('Could not reach the server. Try again.');
      }
    });
  const was = (from: number, to: number) => (Math.round(from) === Math.round(to) ? <>{fmt(to)}</> : <><s>{fmt(from)}</s> <b>{fmt(to)}</b></>);
  return (
    <div className="life-nut-changes">
      <ul>
        {rows.map((r, k) => (
          <li key={r.log_id} className={r.on ? '' : 'is-off'}>
            <label className="life-nut-guess-main">
              <input type="checkbox" checked={r.on} onChange={(e) => set(k, { on: e.target.checked })} />
              <span className="life-nut-food-name">{r.name}<small>{r.servings === 0 ? 'Remove it' : r.note}</small></span>
              <span className="life-nut-row-kcal">{was(r.from.kcal, r.kcal)} kcal</span>
            </label>
            {r.servings > 0 && <p className="life-nut-change-macros">Protein {was(r.from.protein_g, r.protein_g)} g · Carbs {was(r.from.carbs_g, r.carbs_g)} g · Fat {was(r.from.fat_g, r.fat_g)} g</p>}
            {r.servings > 0 && r.can_repeat && r.on && (
              <label className="life-nut-repeat">
                <input type="checkbox" checked={r.repeat} onChange={(e) => set(k, { repeat: e.target.checked })} />
                Do this every time I log this food
              </label>
            )}
          </li>
        ))}
        {extra.map((i, k) => (
          <li key={`new-${k}`} className={i.on ? '' : 'is-off'}>
            <label className="life-nut-guess-main">
              <input type="checkbox" checked={i.on} onChange={(e) => setExtra((xs) => xs.map((x, j) => (j === k ? { ...x, on: e.target.checked } : x)))} />
              <span className="life-nut-food-name">Add {i.name}<small>{[i.portion, i.adjust?.note].filter(Boolean).join(' · ')}</small></span>
              <span className="life-nut-row-kcal">{fmt(i.adjust ? applyDelta(i, i.adjust.delta, i.servings).kcal : i.kcal)} kcal</span>
            </label>
          </li>
        ))}
      </ul>
      {state.note && <p className="life-nut-note">{state.note}</p>}
      {error && <p className="life-nut-error" role="alert">{error}</p>}
      <button type="button" className="life-btn is-primary" disabled={saving || (!keep.length && !add.length)} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
    </div>
  );
}
