'use server';

import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/life/auth';
import { replaceEoSection } from '@/lib/life/shared/eo';

function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === 'string' ? v : '';
}

// Replaces one section (raw lines start..end) of an EO update or presentation.
// `prev` is the section as the editor saw it; if the stored text no longer
// matches, someone else changed it and we refuse rather than overwrite.
// The splice is shared with the iPhone app (src/lib/life/shared/eo.ts).
export async function saveEoSection(formData: FormData) {
  const { supabase } = await requireOwner();
  const id = str(formData, 'id');
  const start = Number(str(formData, 'start'));
  const end = Number(str(formData, 'end'));
  const prev = str(formData, 'prev').replace(/\r\n/g, '\n');
  const text = str(formData, 'text').replace(/\r\n/g, '\n').replace(/\s+$/, '');
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) throw new Error('Bad section range');
  if (text.length > 50000) throw new Error('Section is too long');

  const { data: entry } = await supabase.from('entries').select('id, kind, entry_date, body_md').eq('id', id).in('kind', ['eo_update', 'presentation']).maybeSingle();
  if (!entry) throw new Error('Update not found');
  const body = replaceEoSection(entry.body_md as string, start, end, prev, text);
  const { error } = await supabase.from('entries').update({ body_md: body }).eq('id', id);
  if (error) throw new Error(error.message);

  revalidatePath('/life/eo', 'layout');
}
