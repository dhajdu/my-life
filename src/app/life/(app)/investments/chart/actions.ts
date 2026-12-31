'use server';

import { requireOwner } from '@/lib/life/auth';
import type { Drawing } from '@/lib/life/shared/candles';

// Lines drawn on a chart (chart_drawings). The database checks the owner, the
// name and the shape of the line. Returns whether it was saved.

const at = (t: number | null) => (t === null ? null : new Date(t * 1000).toISOString());

export async function saveDrawing(d: Drawing): Promise<boolean> {
  const { supabase } = await requireOwner();
  const { error } = await supabase.from('chart_drawings').insert({ id: d.id, asset_id: d.asset_id, kind: d.kind, t1: at(d.t1), p1: d.p1, t2: at(d.t2), p2: d.p2 });
  if (error) console.error('saveDrawing', error.message);
  return !error;
}

export async function deleteDrawing(id: string): Promise<boolean> {
  const { supabase } = await requireOwner();
  const { error } = await supabase.from('chart_drawings').delete().eq('id', id);
  if (error) console.error('deleteDrawing', error.message);
  return !error;
}
