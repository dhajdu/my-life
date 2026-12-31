import { readFood } from '@/app/life/(app)/health/nutrition/actions';
import { getOwnerContext } from '@/lib/life/auth';

// The iPhone app's Describe and Photo: the same read as the website's
// /life/health/nutrition/photo. Takes { description } or { photos } (base64
// JPEGs of one meal; app 1.1 sends a single { photo }) and returns Claude's guesses,
// each with its photo_path; nothing is logged here. photoPath is for apps from
// before that, which log one photo for the whole meal.
export const maxDuration = 60;

export async function POST(request: Request) {
  const ctx = await getOwnerContext();
  if (!ctx) return Response.json({ error: 'Not signed in.' }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { description?: unknown; meal?: unknown; date?: unknown; adjust?: unknown; only?: unknown; guesses?: unknown; photo?: unknown; photos?: unknown } | null;
  const fd = new FormData();
  if (typeof body?.description === 'string') fd.set('description', body.description);
  // With the meal and date, a description can also change what's logged there.
  if (typeof body?.meal === 'string') fd.set('meal', body.meal);
  if (typeof body?.date === 'string') fd.set('date', body.date);
  // Adjusting: about one entry (only), or guesses not logged yet (guesses).
  if (body?.adjust === true) fd.set('adjust', 'on');
  if (typeof body?.only === 'string') fd.set('only', body.only);
  if (Array.isArray(body?.guesses)) fd.set('guesses', JSON.stringify(body.guesses));
  for (const p of Array.isArray(body?.photos) ? body.photos : [body?.photo]) {
    if (typeof p === 'string') fd.append('photo', new File([Buffer.from(p, 'base64')], 'food.jpg', { type: 'image/jpeg' }));
  }
  const { items, changes, note, error } = await readFood({ items: [], changes: [], note: null, error: null, readId: null }, fd);
  if (error) return Response.json({ error }, { status: 422 });
  return Response.json({ items, changes, note, photoPath: items.find((i) => i.photo_path)?.photo_path ?? null });
}
