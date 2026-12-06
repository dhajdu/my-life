'use server';

import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/life/auth';
import { isPeriod } from '@/lib/life/metrics';
import { monthReviewRow } from '@/lib/life/month-review';

// Saves the month-end review (all fields), creating the row on first save.
export async function saveMonthReview(formData: FormData) {
  const { supabase } = await requireOwner();
  const period = formData.get('period');
  if (!isPeriod(period)) throw new Error('Invalid month');
  const text = (k: string) => {
    const v = formData.get(k);
    return typeof v === 'string' ? v : null;
  };
  const row = monthReviewRow(period, text('status') === 'done' ? 'done' : 'draft', {
    headline: text('headline'),
    summary: text('summary'),
    grade_health: text('grade_health'),
    grade_business: text('grade_business'),
    health_md: text('health_md'),
    business_md: text('business_md'),
    moves_md: text('moves_md'),
    numbers: text('numbers'),
    closing: text('closing'),
  });
  const { error } = await supabase.from('month_reviews').upsert(row, { onConflict: 'owner_id,period' });
  if (error) throw new Error(error.message);
  revalidatePath(`/life/review/${period}`);
  revalidatePath('/life/review');
  revalidatePath('/life/one-thing');
}
