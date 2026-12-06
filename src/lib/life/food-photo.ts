import 'server-only';
import Anthropic from '@anthropic-ai/sdk';
import { homeCity } from './profile';
import type { Food } from './nutrition';

// Photo log (wireframe C): Claude looks at a meal photo and returns what it
// sees, with portions and macros, matched to my food library where it can.
// These are guesses: nothing is logged until I tick and confirm them.

const MODEL = 'claude-sonnet-5-5';

export type PhotoGuess = {
  name: string;
  portion: string;
  match_food_id: string | null;
  servings: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  confidence: number;
};

const ITEM_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'portion', 'match_food_id', 'servings', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'confidence'],
  properties: {
    name: { type: 'string' },
    portion: { type: 'string' },
    match_food_id: { type: ['string', 'null'] },
    servings: { type: 'number' },
    kcal: { type: 'number' },
    protein_g: { type: 'number' },
    carbs_g: { type: 'number' },
    fat_g: { type: 'number' },
    confidence: { type: 'number' },
  },
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'note'],
  properties: { items: { type: 'array', items: ITEM_SCHEMA }, note: { type: ['string', 'null'] } },
};

function system(library: Food[]): string {
  const lib = library
    .slice(0, 400)
    .map((f) => `${f.id} | ${f.name}${f.brand ? ` (${f.brand})` : ''} | per ${f.serving_qty} ${f.serving_unit}: ${Math.round(f.kcal)} kcal`)
    .join('\n');
  const where = homeCity();
  return `You log food from a photo for a calorie tracker${where ? ` used by someone living in ${where}` : ''}.

List each distinct food or drink you can see, one item each (a bowl of phở is one item; a side of herbs is its own item only if it adds calories worth counting, so skip garnish under 10 kcal).

For each item:
- name: what it is, in the local name where the dish is local (e.g. "Bún chả", "Cà phê sữa đá").
- portion: the amount you see in plain words, e.g. "1 large bowl", "2 rolls", "about 150 g".
- match_food_id: if the item is the same food as one in the library below, its id; otherwise null. Only match when it is truly the same food.
- servings: when matched, how many of that library food's servings are in the photo (e.g. 2 for two rolls when the serving is 1 roll). When not matched, 1.
- kcal, protein_g, carbs_g, fat_g: your estimate for the whole portion you see (not per 100 g). When matched, the library values times servings.
- confidence: 0 to 1, how sure you are of the food and the portion.

If there is no food in the photo, return no items and say so in note. Otherwise note is null or one short line on anything uncertain (e.g. "Hidden under the herbs: assumed pork").

My food library (id | name | serving):
${lib || '(empty)'}`;
}

let client: Anthropic | null = null;
function anthropic() {
  if (!client) client = new Anthropic();
  return client;
}

const n0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

export async function guessFoodsFromPhoto(image: { base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' }, library: Food[]): Promise<{ items: PhotoGuess[]; note: string | null }> {
  const response = await anthropic().messages.create({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: system(library),
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } },
          { type: 'text', text: 'What food is in this photo?' },
        ],
      },
    ],
  });
  if (response.stop_reason === 'refusal') throw new Error('Claude declined to read this photo');
  const text = response.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('No answer from Claude');
  const parsed = JSON.parse(text.text) as { items: PhotoGuess[]; note: string | null };
  const ids = new Set(library.map((f) => f.id));
  const items = (parsed.items ?? []).slice(0, 12).map((i) => ({
    name: String(i.name ?? '').slice(0, 200) || 'Food',
    portion: String(i.portion ?? '').slice(0, 100),
    match_food_id: i.match_food_id && ids.has(i.match_food_id) ? i.match_food_id : null,
    servings: Math.min(20, Math.max(0.25, n0(i.servings) || 1)),
    kcal: n0(i.kcal),
    protein_g: n0(i.protein_g),
    carbs_g: n0(i.carbs_g),
    fat_g: n0(i.fat_g),
    confidence: Math.min(1, n0(i.confidence)),
  }));
  return { items, note: parsed.note ?? null };
}
