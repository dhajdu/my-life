import type { Metadata } from 'next';
import Link from 'next/link';
import { requireOwner } from '@/lib/life/auth';
import { PhotoLog } from '@/components/life/nutrition/PhotoLog';
import { isDateKey } from '@/lib/life/journal';
import { localToday } from '@/lib/life/metrics';
import { lifeTimeZone } from '@/lib/life/profile';
import { MEAL_LABEL, isMeal, mealForHour, type Meal } from '@/lib/life/nutrition';
import { logPhotoItems, readFood } from '../actions';

export const metadata: Metadata = { title: 'Describe or photo', robots: { index: false, follow: false } };
export const maxDuration = 60;

const BASE = '/life/health/nutrition';

// Describe or photo log (wireframe C).
export default async function PhotoPage({ searchParams }: { searchParams: Promise<{ meal?: string; date?: string }> }) {
  await requireOwner();
  const sp = await searchParams;
  const today = localToday();
  const date = typeof sp.date === 'string' && isDateKey(sp.date) && sp.date <= today ? sp.date : today;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: lifeTimeZone(), hour: '2-digit', hour12: false }).format(new Date())) % 24;
  const meal: Meal = isMeal(sp.meal) ? sp.meal : mealForHour(hour);
  const back = `${BASE}/add?meal=${meal}${date === today ? '' : `&date=${date}`}`;
  return (
    <div className="max-w-3xl life-nut-addpage">
      <header className="life-nut-addhead">
        <Link href={back} className="life-btn" aria-label="Back">‹</Link>
        <h1 className="life-page-title">Describe · {MEAL_LABEL[meal]}</h1>
      </header>
      <PhotoLog readAction={readFood} logAction={logPhotoItems} meal={meal} date={date} />
    </div>
  );
}
