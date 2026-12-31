import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import { claude } from '@/lib/life/claude';
import { homeCity } from './profile';
import type { Food, Habit, Macros } from './nutrition';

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
  adjust: Habit | null; // what's different from the full portion, per serving
};

// Signed amounts for a part of a dish: negative for what was left off.
const PART_PROPS = { note: { type: 'string' }, kcal: { type: 'number' }, protein_g: { type: 'number' }, carbs_g: { type: 'number' }, fat_g: { type: 'number' } };
const PART = ['note', 'kcal', 'protein_g', 'carbs_g', 'fat_g'];

const ITEM_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'portion', 'match_food_id', 'servings', 'kcal', 'protein_g', 'carbs_g', 'fat_g', 'confidence', 'photo', 'part'],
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
    part: { anyOf: [{ type: 'null' }, { type: 'object', additionalProperties: false, required: PART, properties: PART_PROPS }] },
  },
};

// A change to a food already logged for this meal: either the whole entry
// scaled by `fraction` (0 removes it), or a part of it taken off or added.
export type LogChange = { log_id: string; note: string } & ({ kind: 'whole'; fraction: number } | { kind: 'part'; delta: Macros });

const CHANGE_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['log_id', 'kind', 'fraction', ...PART],
  properties: { log_id: { type: 'string' }, kind: { type: 'string', enum: ['whole', 'part'] }, fraction: { type: 'number' }, ...PART_PROPS },
};

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'changes', 'note'],
  properties: { items: { type: 'array', items: ITEM_SCHEMA }, changes: { type: 'array', items: CHANGE_SCHEMA }, note: { type: ['string', 'null'] } },
};

// What is already logged for the meal I'm describing, so I can say
// "I only ate half the rice" and Claude changes that entry instead of adding one.
// `already` says what was changed about it before.
export type LoggedFood = Macros & { id: string; name: string; servings: number; already: string | null };

function system(library: Food[], from: 'photo' | 'text', logged: LoggedFood[], adjusting: boolean): string {
  const lib = library
    .slice(0, 400)
    .map((f) => `${f.id} | ${f.name}${f.brand ? ` (${f.brand})` : ''} | per ${f.serving_qty} ${f.serving_unit}: ${Math.round(f.kcal)} kcal${f.habit ? ` | usually: ${f.habit.note}` : ''}`)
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
- part: ${from === 'text' ? 'null, unless the item is matched and they left out or added part of that dish (e.g. a broken rice plate with only half the rice). Then keep servings and the numbers above for the full dish, and give the part here: note (up to 6 words, e.g. "Half the rice off") and its kcal, protein_g, carbs_g and fat_g, negative for food left off, positive for food added. When not matched, put it in your estimate and the portion instead' : 'null'}.

A library food marked "usually" gets that change applied for me afterwards: match it as normal and don't take it off yourself.

${
    from === 'text' && logged.length
      ? `Already logged for this meal (id | name | servings | kcal | protein g | carbs g | fat g | already changed):
${logged.map((l) => `${l.id} | ${l.name} | ${l.servings} | ${Math.round(l.kcal)} | ${Math.round(l.protein_g)} | ${Math.round(l.carbs_g)} | ${Math.round(l.fat_g)} | ${l.already ?? 'no'}`).join('\n')}

When the description changes something already logged (e.g. "I only ate half the rice", "no coke", "make the chicken two servings"), put it in changes, not items. One change per entry:
- log_id: that entry's id.
- kind "whole": the entry as a whole was more or less than logged, or the food they mention is the entire entry (e.g. "half the rice" when rice is its own entry). fraction is how much of what is logged now was eaten: 0.5 for half, 0 for not eaten at all, 2 for double. Set the four amounts to 0.
- kind "part": only a part of the dish changed (e.g. half the rice of a rice plate, no sauce, extra meat). Give that part's kcal, protein_g, carbs_g and fat_g, estimated for this dish at its logged size: negative for what was left off, positive for more. For "half the rice", that is half of the rice in the dish. Never take off more than the dish has. Leave every other part alone. Set fraction to 1.
- note: up to 6 words on how it differs from the full portion, e.g. "Half the rice off", "Ate half", "No sauce". When the entry was already changed, the numbers above already include that: change only what is new, and make note cover both.
If several entries contain what they mention and they don't say which, give a change for each. Something extra that came with the meal (e.g. a fried egg) is a new item, not a change.
${adjusting ? "They are adjusting this logged meal, so only add an item when they say they had something that isn't listed above. If they mention leaving out or changing something that isn't in the meal, change nothing and say so in note." : "Only add to items food that isn't logged yet."}

`
      : 'changes: always an empty list.\n\n'
  }If there is no food${from === 'photo' ? ' in the photos' : ' in the description'} and nothing to change, return no items and no changes and say so in note. Otherwise note is null or one short line on anything uncertain (e.g. "Hidden under the herbs: assumed pork").

My food library (id | name | serving):
${lib || '(empty)'}`;
}


const signed = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-5000, Math.min(5000, v)) : 0);
const phrase = (v: unknown) => String(v ?? '').trim().slice(0, 80) || 'Adjusted';
const partOf = (p: Record<string, unknown>): Macros => ({ kcal: signed(p.kcal), protein_g: signed(p.protein_g), carbs_g: signed(p.carbs_g), fat_g: signed(p.fat_g) });
const n0 = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);

export type FoodImage = { base64: string; mediaType: 'image/jpeg' | 'image/png' | 'image/webp' };
export type FoodInput = { images: FoodImage[] } | { text: string };

export async function guessFoods(input: FoodInput, library: Food[], logged: LoggedFood[] = [], adjusting = false): Promise<{ items: PhotoGuess[]; changes: LogChange[]; note: string | null }> {
  const content: Anthropic.ContentBlockParam[] =
    'images' in input
      ? [
          ...input.images.flatMap((i, k) => [
            { type: 'text' as const, text: `Photo ${k + 1}:` },
            { type: 'image' as const, source: { type: 'base64' as const, media_type: i.mediaType, data: i.base64 } },
          ]),
          { type: 'text', text: input.images.length > 1 ? `What food is in these ${input.images.length} photos of one meal?` : 'What food is in this photo?' },
        ]
      : [{ type: 'text', text: `${adjusting ? 'What to change about this meal' : 'What I ate'}:\n${input.text}` }];
  const response = await (await claude()).messages.create({
    model: MODEL,
    max_tokens: 8000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: system(library, 'images' in input ? 'photo' : 'text', logged, adjusting),
    messages: [{ role: 'user', content }],
  });
  if (response.stop_reason === 'refusal') throw new Error('images' in input ? 'Claude declined to read this photo' : 'Claude declined to read that description');
  const text = response.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') throw new Error('No answer from Claude');
  const parsed = JSON.parse(text.text) as { items: (PhotoGuess & { part?: Record<string, unknown> | null })[]; changes?: Record<string, unknown>[]; note: string | null };
  const byId = new Map(library.map((f) => [f.id, f]));
  const items = (parsed.items ?? []).slice(0, 30).map((i) => {
    const food = i.match_food_id ? byId.get(i.match_food_id) : undefined;
    const servings = Math.min(20, Math.max(0.25, n0(i.servings) || 1));
    const part = food && i.part ? partOf(i.part) : null;
    return {
    name: String(i.name ?? '').slice(0, 200) || 'Food',
    portion: String(i.portion ?? '').slice(0, 100),
    match_food_id: food ? food.id : null,
    servings,
    kcal: n0(i.kcal),
    protein_g: n0(i.protein_g),
    carbs_g: n0(i.carbs_g),
    fat_g: n0(i.fat_g),
    confidence: Math.min(1, n0(i.confidence)),
    photo: 'images' in input ? Math.min(input.images.length, Math.max(1, Math.round(n0(i.photo)))) : 0,
    // What they said wins; otherwise what I always change about this food.
    adjust: part ? { note: phrase(i.part?.note), delta: { kcal: part.kcal / servings, protein_g: part.protein_g / servings, carbs_g: part.carbs_g / servings, fat_g: part.fat_g / servings } } : food?.habit ?? null,
    };
  });
  const known = new Set(logged.map((l) => l.id));
  const seen = new Set<string>();
  const changes = (parsed.changes ?? []).flatMap((c): LogChange[] => {
    const log_id = String(c.log_id ?? '');
    if (!known.has(log_id) || seen.has(log_id)) return [];
    seen.add(log_id);
    const note = phrase(c.note);
    return [c.kind === 'part' ? { log_id, note, kind: 'part', delta: partOf(c) } : { log_id, note, kind: 'whole', fraction: Math.min(20, n0(c.fraction)) }];
  });
  return { items, changes, note: parsed.note ?? null };
}
