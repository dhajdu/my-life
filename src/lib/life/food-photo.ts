import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import { claude } from '@/lib/life/claude';
import { homeCity } from './profile';
import type { Food } from './nutrition';

// Photo log (wireframe C): Claude looks at photos of a meal, or reads my own
// description of what I ate, and returns each food with portions and macros,
// matched to my food library where it can. These are guesses: nothing is
// logged until I tick and confirm them.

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
  photo: number; // which photo shows it best, from 1; 0 for a description
};

const ITEM_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'portion', 'match_food_id', 'servings', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'confidence', 'photo'],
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
    photo: { type: 'integer' },
  },
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'note'],
  properties: { items: { type: 'array', items: ITEM_SCHEMA }, note: { type: ['string', 'null'] } },
};

function system(library: Food[], from: 'photo' | 'text'): string {
  const lib = library
    .slice(0, 400)
    .map((f) => `${f.id} | ${f.name}${f.brand ? ` (${f.brand})` : ''} | per ${f.serving_qty} ${f.serving_unit}: ${Math.round(f.kcal)} kcal`)
    .join('\n');
  const where = homeCity();
  const intro =
    from === 'photo'
      ? `You log food from one or more photos for a calorie tracker${where ? ` used by someone living in ${where}` : ''}.

List each distinct food or drink you can see, one item each (a bowl of phở is one item; a side of herbs is its own item only if it adds calories worth counting, so skip garnish under 10 kcal).

Several photos are one meal: they may show different dishes, or the same dish again from another angle. List every dish across all the photos, and count a dish that appears in more than one photo only once.`
      : `You log food from the eater's own description for a calorie tracker${where ? ` used by someone living in ${where}` : ''}.

List each food or drink they describe, one item each. When they spell out the parts of a dish (e.g. a sandwich: the bread, each meat, each cheese, the spreads), give each part its own item so they can adjust it; otherwise a named dish is one item. Use the amounts they give exactly, including fractions (half a sandwich means one slice of bread). Where they say "a little" or "minimal", estimate a small amount. Include spreads and sauces they mention, even small ones.`;
  return `${intro}

Write everything (name, portion, note) in English.

For each item:
- name: what it is, in plain English, even when the packaging or menu is in another language (e.g. "Grilled pork with rice noodles", "Iced coffee with condensed milk"). Keep a local name only when English speakers use it too (e.g. "Pho", "Banh mi").
- portion: the amount in plain words, e.g. "1 large bowl", "2 rolls", "3 slices", "about 150 g".
- match_food_id: if the item is the same food as one in the library below, its id; otherwise null. Only match when it is truly the same food.
- servings: when matched, how many of that library food's servings there are (e.g. 2 for two rolls when the serving is 1 roll). When not matched, 1.
- kcal, protein_g, carbs_g, fat_g: your estimate for the whole portion (not per 100 g). When matched, the library values times servings.
- confidence: 0 to 1, how sure you are of the food and the portion.
- photo: ${from === 'photo' ? 'the number of the photo that shows this food best (the first photo is 1)' : '0'}.

If there is no food${from === 'photo' ? ' in the photos' : ' in the description'}, return no items and say so in note. Otherwise note is null or one short line on anything uncertain (e.g. "Hidden under the herbs: assumed pork").

My food library (id | name | serving):
${lib || '(empty)'}`;
}


const n0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

export type FoodImage = { base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' };
export type FoodInput = { images: FoodImage[] } | { text: string };

export async function guessFoods(input: FoodInput, library: Food[]): Promise<{ items: PhotoGuess[]; note: string | null }> {
  const content: Anthropic.ContentBlockParam[] =
    'images' in input
      ? [
          ...input.images.flatMap((i, k) => [
            { type: 'text' as const, text: `Photo ${k + 1}:` },
            { type: 'image' as const, source: { type: 'base64' as const, media_type: i.mediaType, data: i.base64 } },
          ]),
          { type: 'text', text: input.images.length > 1 ? `What food is in these ${input.images.length} photos of one meal?` : 'What food is in this photo?' },
        ]
      : [{ type: 'text', text: `What I ate:\n${input.text}` }];
  const response = await (await claude()).messages.create({
    model: MODEL,
    max_tokens: 8000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: system(library, 'images' in input ? 'photo' : 'text'),
    messages: [{ role: 'user', content }],
  });
  if (response.stop_reason === 'refusal') throw new Error('images' in input ? 'Claude declined to read this photo' : 'Claude declined to read that description');
  const text = response.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('No answer from Claude');
  const parsed = JSON.parse(text.text) as { items: PhotoGuess[]; note: string | null };
  const ids = new Set(library.map((f) => f.id));
  const items = (parsed.items ?? []).slice(0, 30).map((i) => ({
    name: String(i.name ?? '').slice(0, 200) || 'Food',
    portion: String(i.portion ?? '').slice(0, 100),
    match_food_id: i.match_food_id && ids.has(i.match_food_id) ? i.match_food_id : null,
    servings: Math.min(20, Math.max(0.25, n0(i.servings) || 1)),
    kcal: n0(i.kcal),
    protein_g: n0(i.protein_g),
    carbs_g: n0(i.carbs_g),
    fat_g: n0(i.fat_g),
    confidence: Math.min(1, n0(i.confidence)),
    photo: 'images' in input ? Math.min(input.images.length, Math.max(1, Math.round(n0(i.photo)))) : 0,
  }));
  return { items, note: parsed.note ?? null };
}
