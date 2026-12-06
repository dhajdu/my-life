// The month-end review's shape, grades and save rules with no server imports,
// shared by the website (src/lib/life/month-review.ts, review/actions.ts) and
// the iPhone app. One row per month in `month_reviews`.
export type MonthReview = {
  id: string;
  period: string;
  headline: string | null;
  summary: string | null;
  grade_health: string | null;
  grade_business: string | null;
  health_md: string;
  business_md: string;
  moves_md: string;
  numbers: string[];
  closing: string | null;
  status: 'draft' | 'done';
  updated_at: string;
};

export const MONTH_REVIEW_COLUMNS = 'id, period, headline, summary, grade_health, grade_business, health_md, business_md, moves_md, numbers, closing, status, updated_at';

// Letter grades read as a tone: A and B are fine, C is a warning, D and F are a miss.
export function gradeTone(g: string | null): 'good' | 'warn' | 'bad' | 'none' {
  if (!g) return 'none';
  const l = g.trim()[0]?.toUpperCase();
  return l === 'A' || l === 'B' ? 'good' : l === 'C' ? 'warn' : 'bad';
}

export type MonthReviewInput = Partial<Record<'headline' | 'summary' | 'grade_health' | 'grade_business' | 'health_md' | 'business_md' | 'moves_md' | 'numbers' | 'closing', string | null>>;

// The row to upsert (onConflict owner_id,period) from the form's text fields.
export function monthReviewRow(period: string, status: 'draft' | 'done', input: MonthReviewInput) {
  const str = (k: keyof MonthReviewInput) => {
    const t = (input[k] ?? '').trim();
    return t === '' ? null : t;
  };
  return {
    period,
    headline: str('headline')?.slice(0, 200) ?? null,
    summary: str('summary')?.slice(0, 1000) ?? null,
    grade_health: str('grade_health')?.slice(0, 3) ?? null,
    grade_business: str('grade_business')?.slice(0, 3) ?? null,
    health_md: str('health_md') ?? '',
    business_md: str('business_md') ?? '',
    moves_md: str('moves_md') ?? '',
    numbers: (str('numbers') ?? '').split(/\n|,/).map((s) => s.trim()).filter(Boolean).slice(0, 12),
    closing: str('closing')?.slice(0, 300) ?? null,
    status,
  };
}

// Periods are YYYY-MM.
export function isPeriod(s: unknown): s is string {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}$/.test(s)) return false;
  const m = Number(s.slice(5));
  return m >= 1 && m <= 12;
}

export function shiftPeriod(period: string, months: number): string {
  const y = Number(period.slice(0, 4));
  const m = Number(period.slice(5, 7)) - 1 + months;
  return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
}

export function periodLabel(period: string, style: 'long' | 'short' = 'long'): string {
  return new Date(`${period}-01T00:00:00Z`).toLocaleDateString('en-US', { month: style, year: 'numeric', timeZone: 'UTC' });
}
