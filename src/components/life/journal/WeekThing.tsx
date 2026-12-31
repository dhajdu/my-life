'use client';

import { useRef, useState } from 'react';
import type { GoalRow, Track } from '@/lib/life/focus';
import { saveWeekThing } from '@/app/life/(app)/goals/actions';

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

// One track's commitment for the week, edited in place on Today: Enter or
// leaving the field saves, saving it empty clears it. It sits inside the day's
// AutoSaveForm but is a goal, not a journal field, so it has no name, keeps its
// typing from marking the day as changed, and saves by its own action.
export function WeekThing({ week, track, label, placeholder, goal }: { week: string; track: Track; label: string; placeholder: string; goal?: Pick<GoalRow, 'id' | 'title' | 'status'> }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const saved = useRef({ id: goal?.id ?? null, title: goal?.title ?? '' });
  const busy = useRef(false);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  async function save() {
    const el = input.current;
    if (!el || busy.current) return;
    const title = clean(el.value);
    if (title === clean(saved.current.title)) return;
    busy.current = true;
    setState('saving');
    try {
      saved.current = { id: await saveWeekThing({ week, track, id: saved.current.id, title }), title };
      setState('saved');
    } catch {
      setState('error');
      return;
    } finally {
      busy.current = false;
    }
    // Edited again while that save was in flight, and focus has already left.
    if (document.activeElement !== el) save();
  }

  return (
    <label className="life-today-commit">
      <span>
        {label}
        <small className={state === 'error' ? 'is-error' : undefined} aria-live="polite">
          {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved ✓' : state === 'error' ? 'Could not save. Click in and out to try again.' : ''}
        </small>
      </span>
      <textarea
        ref={input}
        rows={1}
        className={goal ? `is-${goal.status}` : undefined}
        defaultValue={goal?.title ?? ''}
        maxLength={200}
        placeholder={placeholder}
        autoComplete="off"
        onInput={(e) => e.stopPropagation()}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          e.currentTarget.blur();
        }}
      />
    </label>
  );
}
