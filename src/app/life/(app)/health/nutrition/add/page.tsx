import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { requireOwner } from '@/lib/life/auth';
import { FoodList, OffList, SavedMealList } from '@/components/life/nutrition/FoodList';
import { NewFoodForm } from '@/components/life/nutrition/NewFoodForm';
import { ServingsPicker } from '@/components/life/nutrition/ServingsPicker';
import { isDateKey } from '@/lib/life/journal';
import { formatDate, localToday } from '@/lib/life/metrics';
import { lifeTimeZone } from '@/lib/life/profile';
import { MEAL_LABEL, getAllFoods, getFood, getFrequent, getRecent, getSavedMeals, isMeal, mealForHour, servingLabel, type Food, type Meal } from '@/lib/life/nutrition';
import { searchLibrary, searchOpenFoodFacts, searchUsda } from '@/lib/life/food-search';
import { deleteSavedMeal, logFood, logSavedMeal } from '../actions';

export const metadata: Metadata = { title: 'Add food', robots: { index: false, follow: false } };

const BASE = '/life/health/nutrition';
const TABS = { recent: 'Recent', frequent: 'Frequent', meals: 'My meals', all: 'All foods', new: '+ New food' } as const;
type Tab = keyof typeof TABS;

type SP = { meal?: string; date?: string; q?: string; tab?: string; food?: string; name?: string };
const one = (v: unknown) => (typeof v === 'string' ? v : undefined);

function currentHour(): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: lifeTimeZone(), hour: '2-digit', hour12: false }).format(new Date())) % 24;
}

async function OffResults({ q, meal, date, have }: { q: string; meal: Meal; date: string; have: Set<string> }) {
  const hits = await searchOpenFoodFacts(q);
  if (hits === null) return <p className="life-nut-empty">Open Food Facts didn&apos;t answer. Try again, or add the food by hand.</p>;
  const fresh = hits.filter((h) => !have.has(h.code));
  if (!fresh.length) return <p className="life-nut-empty">Nothing on Open Food Facts for “{q}”.</p>;
  return <OffList foods={fresh} meal={meal} date={date} />;
}

async function UsdaResults({ q, meal, date, have }: { q: string; meal: Meal; date: string; have: Set<string> }) {
  const hits = await searchUsda(q);
  if (hits === null) return <p className="life-nut-empty">USDA didn&apos;t answer. Try again later.</p>;
  const fresh = hits.filter((h) => !have.has(h.code));
  if (!fresh.length) return <p className="life-nut-empty">Nothing in USDA for “{q}”.</p>;
  return <OffList foods={fresh} meal={meal} date={date} source="usda" />;
}

// Add food (wireframe B): Recent first, tuned to the meal; search falls
// through from my library to Open Food Facts; or type a new food in.
export default async function AddFoodPage({ searchParams }: { searchParams: Promise<SP> }) {
  const { supabase } = await requireOwner();
  const sp = await searchParams;
  const today = localToday();
  const rawDate = one(sp.date);
  const date = rawDate && isDateKey(rawDate) && rawDate <= today ? rawDate : today;
  const rawMeal = one(sp.meal);
  const meal: Meal = isMeal(rawMeal) ? rawMeal : mealForHour(currentHour());
  const q = (one(sp.q) ?? '').trim().slice(0, 100);
  const rawTab = one(sp.tab);
  const tab: Tab = rawTab && rawTab in TABS ? (rawTab as Tab) : 'recent';
  const foodId = one(sp.food);

  const keep = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams({ meal, ...(date === today ? {} : { date }) });
    for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
    return `${BASE}/add?${p}`;
  };
  const hrefFor = (f: Food) => keep({ q: q || undefined, tab: q ? undefined : tab, food: f.id });
  const back = date === today ? BASE : `${BASE}?date=${date}`;

  const [picked, list] = await Promise.all([
    foodId && /^[0-9a-f-]{36}$/.test(foodId) ? getFood(supabase, foodId) : null,
    q ? searchLibrary(supabase, q) : tab === 'recent' ? getRecent(supabase, meal) : tab === 'frequent' ? getFrequent(supabase) : tab === 'all' ? getAllFoods(supabase) : null,
  ]);
  const refs = q ? (await supabase.from('foods').select('source, source_ref').in('source', ['off', 'usda'])).data ?? [] : [];
  const offCodes = new Set(refs.filter((r) => r.source === 'off').map((r) => r.source_ref as string));
  const usdaCodes = new Set(refs.filter((r) => r.source === 'usda').map((r) => r.source_ref as string));
  const savedMeals = !q && tab === 'meals' ? await getSavedMeals(supabase, meal) : [];

  return (
    <div className="max-w-3xl life-nut-addpage">
      <header className="life-nut-addhead">
        <Link href={back} className="life-btn" aria-label="Close">✕</Link>
        <div>
          <h1 className="life-page-title">Add to {MEAL_LABEL[meal]}</h1>
          {date !== today && <p className="life-page-sub">{formatDate(date, { weekday: 'long', month: 'long', day: 'numeric' })}</p>}
        </div>
      </header>

      {picked && (
        <section className="life-card life-nut-picked" aria-label={`Add ${picked.name}`}>
          <h2>{picked.name}{picked.brand && <small> · {picked.brand}</small>}</h2>
          <ServingsPicker action={logFood} foodId={picked.id} meal={meal} date={date} serving={servingLabel(picked)}
            per={{ kcal: picked.kcal, protein_g: picked.protein_g, carbs_g: picked.carbs_g, fat_g: picked.fat_g }} />
        </section>
      )}

      <form action={`${BASE}/add`} className="life-nut-search" role="search">
        <input type="hidden" name="meal" value={meal} />
        {date !== today && <input type="hidden" name="date" value={date} />}
        <input type="search" name="q" defaultValue={q} placeholder="Search foods…" aria-label="Search foods" autoComplete="off" enterKeyHint="search" />
        <button type="submit" className="life-btn">Search</button>
        <Link href={`${BASE}/photo?meal=${meal}${date === today ? '' : `&date=${date}`}`} className="life-btn" aria-label="Describe what I ate or log from a photo">✍️ 📷</Link>
      </form>

      {q ? (
        <div className="space-y-3">
          <h2 className="life-nut-h">My foods</h2>
          <FoodList foods={list ?? []} hrefFor={hrefFor} empty={`No food in my library matches “${q}”.`} />
          <h2 className="life-nut-h">Open Food Facts</h2>
          <Suspense fallback={<p className="life-nut-empty">Searching Open Food Facts…</p>}>
            <OffResults q={q} meal={meal} date={date} have={offCodes} />
          </Suspense>
          <h2 className="life-nut-h">USDA (whole foods, per 100 g)</h2>
          <Suspense fallback={<p className="life-nut-empty">Searching USDA…</p>}>
            <UsdaResults q={q} meal={meal} date={date} have={usdaCodes} />
          </Suspense>
          <p className="life-nut-note">
            Not there? <Link href={keep({ tab: 'new', name: q })}>Add “{q}” by hand</Link>.
          </p>
        </div>
      ) : (
        <>
          <nav className="life-nut-tabs" aria-label="Food lists">
            {(Object.keys(TABS) as Tab[]).map((t) => (
              <Link key={t} href={keep({ tab: t })} aria-current={t === tab ? 'page' : undefined} scroll={false}>{TABS[t]}</Link>
            ))}
          </nav>
          {tab === 'new' ? (
            <NewFoodForm meal={meal} date={date} name={one(sp.name)} />
          ) : tab === 'meals' ? (
            <SavedMealList meals={savedMeals} meal={meal} date={date} logAction={logSavedMeal} deleteAction={deleteSavedMeal} />
          ) : (
            <FoodList foods={list ?? []} hrefFor={hrefFor}
              empty={tab === 'recent' ? 'Nothing logged yet. Search, or pick from All foods.' : tab === 'frequent' ? 'Foods you log often will show here.' : 'No foods yet.'} />
          )}
        </>
      )}
    </div>
  );
}
