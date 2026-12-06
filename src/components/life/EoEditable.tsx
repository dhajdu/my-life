'use client';

import { useState } from 'react';
import { saveEoSection } from '@/app/life/(app)/eo/[id]/actions';
import { SaveButton } from '@/components/life/SaveButton';

// One EO section card: the rendered view with an Edit button, or the section's
// markdown in a textarea. Saving rewrites only these lines of the entry.
export function EoEditable({
  entryId, start, end, prev, head, label, children,
}: {
  entryId: string; start: number; end: number; prev: string; head: React.ReactNode; label: string; children: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const rows = Math.min(28, Math.max(4, prev.split('\n').length + 1));

  const edit = (
    <button type="button" className="life-eo-edit" onClick={() => setEditing(true)} aria-label={`Edit ${label}`}>
      Edit
    </button>
  );

  if (!editing) {
    return (
      <>
        {head ? <div className="life-eo-sec-bar">{head}{edit}</div> : <div className="life-eo-sec-bar is-bare">{edit}</div>}
        {children}
      </>
    );
  }

  return (
    <form action={saveEoSection} onSubmit={() => setEditing(false)} className="life-eo-form">
      <input type="hidden" name="id" value={entryId} />
      <input type="hidden" name="start" value={start} />
      <input type="hidden" name="end" value={end} />
      <input type="hidden" name="prev" value={prev} />
      <textarea name="text" defaultValue={prev} rows={rows} autoFocus aria-label={`Edit ${label}`} />
      <div className="life-eo-form-foot">
        <SaveButton className="life-btn is-primary">Save</SaveButton>
        <button type="button" className="life-btn" onClick={() => setEditing(false)}>Cancel</button>
        <span className="life-eo-form-hint">Markdown: **bold**, - lists, **Feelings:**, **Headline:**</span>
      </div>
    </form>
  );
}
