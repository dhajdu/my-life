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
  const body = (await request.json().catch(() => null)) as { description?: unknown; photo?: unknown; photos?: unknown } | null;
  const fd = new FormData();
  if (typeof body?.description === 'string') fd.set('description', body.description);
  for (const p of Array.isArray(body?.photos) ? body.photos : [body?.photo]) {
    if (typeof p === 'string') fd.append('photo', new File([Buffer.from(p, 'base64')], 'food.jpg', { type: 'image/jpeg' }));
  }
  const { items, note, error } = await readFood({ items: [], note: null, error: null, readId: null }, fd);
  if (error) return Response.json({ error }, { status: 422 });
  return Response.json({ items, note, photoPath: items.find((i) => i.photo_path)?.photo_path ?? null });
}
