import 'server-only';
import type { Db } from './metrics';
import { MONTH_REVIEW_COLUMNS, type MonthReview } from './shared/month-review';

// The month-end review in the owner's format: health graded first, then business,
// then next month's moves. Shape, grades and save rules: ./shared/month-review.
export { MONTH_REVIEW_COLUMNS, gradeTone, monthReviewRow, type MonthReview } from './shared/month-review';

export async function getMonthReviews(db: Db): Promise<MonthReview[]> {
  const { data, error } = await db.from('month_reviews').select(MONTH_REVIEW_COLUMNS).order('period', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as MonthReview[];
}

export async function getMonthReview(db: Db, period: string): Promise<MonthReview | null> {
  const { data, error } = await db.from('month_reviews').select(MONTH_REVIEW_COLUMNS).eq('period', period).maybeSingle();
  if (error) throw new Error(error.message);
  return (data as MonthReview | null) ?? null;
}
