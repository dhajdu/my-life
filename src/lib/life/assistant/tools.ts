import 'server-only';
import { lifeAdmin } from '@/lib/life/supabase-admin';
import { addDays, localToday, weekStart } from '@/lib/life/metrics';
import { lifeTimeZone } from '@/lib/life/profile';
import { fold } from '@/lib/life/food-search';
import { logValues, toHabit } from '@/lib/life/shared/food-adjust';

// Tools for the personal assistant (any MCP client). Every query runs through
// life_assistant_run as the life_assistant role, so Postgres limits it to the
// journal, to-dos, travel, goals, and weight (migration
// 20261108010000_life_assistant.sql). The SQL is fixed here; the model only
// supplies arguments, passed as the jsonb $1.

type Args = Record<string, unknown>;
type Schema = { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties: false };
export type Tool = { name: string; description: string; inputSchema: Schema; write?: boolean; run: (args: Args, owner: string) => Promise<unknown> };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function q(owner: string, sql: string, args: Args = {}): Promise<Record<string, unknown>[]> {
  const { data, error } = await lifeAdmin.rpc('life_assistant_run', { q: sql, args, owner });
  if (error) throw new Error(error.message);
  return (data ?? []) as Record<string, unknown>[];
}

function date(v: unknown, fallback: string): string {
  if (v === undefined || v === null || v === '') return fallback;
  if (typeof v !== 'string' || !DATE.test(v)) throw new Error('Dates are YYYY-MM-DD');
  return v;
}

function num(v: unknown, name: string, min: number, max: number): number {
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n) || n < min || n > max) throw new Error(`${name} must be between ${min} and ${max}`);
  return n;
}

function schema(properties: Record<string, unknown> = {}, required: string[] = []): Schema {
  return { type: 'object', properties, required, additionalProperties: false };
}

const dateProp = (what: string) => ({ type: 'string', description: `${what} (YYYY-MM-DD, local time in ${lifeTimeZone()}). Defaults to today.` });
const METRIC = { weight: 'weight_kg' } as const;

const JOURNAL_DAY = `select entry_date, title, fields, body_md from entries
  where kind = 'journal' and entry_date = ($1->>'date')::date
  order by (fields is not null) desc, updated_at desc limit 1`;

const OPEN_TODOS = `select id, title, parent_id, added_on, planned_on, sort_order from todos
  where done_on is null and dropped_on is null order by sort_order, added_on`;

async function logMeasurement(owner: string, slug: string, day: string, value: number) {
  const rows = await q(
    owner,
    `insert into measurements (metric_id, measured_on, value)
     select id, ($1->>'date')::date, ($1->>'value')::numeric from metrics where slug = $1->>'slug'
     on conflict (owner_id, metric_id, measured_on) do update set value = excluded.value
     returning measured_on, value`,
    { slug, date: day, value }
  );
  if (!rows.length) throw new Error('Metric not found');
  return rows[0];
}


const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
type FoodRow = { id: string; name: string; brand: string | null; serving_qty: number; serving_unit: string; kcal: number; protein_g: number | null; carbs_g: number | null; fat_g: number | null; use_count: number; habit: unknown };

// The library food a spoken name means: an exact name first (accents
// ignored), then one whose name holds every word, most used first.
function matchFood(foods: FoodRow[], name: string): FoodRow | null {
  const want = fold(name);
  const exact = foods.find((f) => fold(f.name) === want);
  if (exact) return exact;
  const words = want.split(/\s+/).filter(Boolean);
  const hits = foods.filter((f) => {
    const hay = fold(`${f.name} ${f.brand ?? ''}`);
    return words.every((w) => hay.includes(w));
  });
  return hits.sort((a, b) => b.use_count - a.use_count)[0] ?? null;
}


const NUTRITION_DAYS = `select eaten_on, round(sum(kcal)) as kcal, round(sum(protein_g)) as protein_g, round(sum(carbs_g)) as carbs_g, round(sum(fat_g)) as fat_g, count(*) as items
  from food_log where eaten_on between ($1->>'from')::date and ($1->>'to')::date group by eaten_on order by eaten_on`;

export const TOOLS: Tool[] = [
  {
    name: 'get_today',
    description: "The owner's day at a glance: today's One Thing (business and health) from the journal, this week's and this month's One Thing and goals, open to-dos planned for today, any trip in progress, and the latest measurements.",
    inputSchema: schema(),
    async run(_args, owner) {
      const today = localToday();
      const [day, goals, todos, trips, latest] = await Promise.all([
        q(owner, JOURNAL_DAY, { date: today }),
        q(owner, `select title, horizon, period, focus, track, status, due_on from goals
          where status = 'open' and ((horizon = 'week' and period = $1->>'week') or (horizon = 'month' and period = $1->>'month') or horizon in ('year','vision'))
          order by focus desc, horizon`, { week: weekStart(today), month: today.slice(0, 7) }),
        q(owner, `select id, title, planned_on from todos where done_on is null and dropped_on is null and parent_id is null and planned_on <= ($1->>'today')::date order by sort_order`, { today }),
        q(owner, `select id, title, start_on, end_on, purpose from trips where start_on <= ($1->>'today')::date and coalesce(end_on, start_on) >= ($1->>'today')::date`, { today }),
        q(owner, `select distinct on (m.slug) m.slug, x.measured_on, x.value, m.unit from measurements x join metrics m on m.id = x.metric_id order by m.slug, x.measured_on desc`),
      ]);
      const f = (day[0]?.fields ?? null) as { one_thing?: string; one_thing_health?: string } | null;
      return {
        today,
        one_thing: f?.one_thing || null,
        one_thing_health: f?.one_thing_health || null,
        journal_written: day.length > 0,
        goals,
        todos_today: todos,
        trip_in_progress: trips[0] ?? null,
        latest_measurements: latest,
      };
    },
  },
  {
    name: 'get_journal',
    description: "One journal day: the One Thing, gratitude, notes (NHB) and the full text. Journal only; other notes are not available.",
    inputSchema: schema({ date: dateProp('The day') }),
    async run(args, owner) {
      const rows = await q(owner, JOURNAL_DAY, { date: date(args.date, localToday()) });
      return rows[0] ?? { message: 'No journal entry for that day.' };
    },
  },
  {
    name: 'search_journal',
    description: 'Full-text search across journal days. Returns matching days newest first with a short excerpt.',
    inputSchema: schema({ text: { type: 'string', description: 'Words to search for' }, limit: { type: 'integer', minimum: 1, maximum: 30 } }, ['text']),
    async run(args, owner) {
      const text = String(args.text ?? '').trim().slice(0, 200);
      if (!text) throw new Error('Give some words to search for');
      return q(
        owner,
        `select entry_date, title, left(body_md, 400) as excerpt from entries
         where kind = 'journal' and search @@ websearch_to_tsquery('english', $1->>'text')
         order by entry_date desc limit ($1->>'limit')::int`,
        { text, limit: Math.min(30, Math.max(1, Number(args.limit) || 10)) }
      );
    },
  },
  {
    name: 'list_todos',
    description: "The to-do list. 'open' (default) is everything not done or dropped, in the owner's order; items with planned_on today or earlier are on today's list. 'done' is what got done from a date onward.",
    inputSchema: schema({ status: { type: 'string', enum: ['open', 'done'] }, since: dateProp("For 'done': from this day. Defaults to 7 days ago;") }),
    async run(args, owner) {
      if (args.status === 'done') {
        const since = date(args.since, addDays(localToday(), -7));
        return q(owner, `select id, title, parent_id, done_on from todos where done_on >= ($1->>'since')::date order by done_on desc`, { since });
      }
      return q(owner, OPEN_TODOS);
    },
  },
  {
    name: 'add_todo',
    description: "Adds a to-do to the end of today's list.",
    inputSchema: schema({ title: { type: 'string', description: 'What to do' } }, ['title']),
    write: true,
    async run(args, owner) {
      const title = String(args.title ?? '').trim().slice(0, 300);
      if (!title) throw new Error('Give the to-do a title');
      const today = localToday();
      const rows = await q(
        owner,
        `insert into todos (title, added_on, planned_on, sort_order, source)
         select $1->>'title', ($1->>'today')::date, ($1->>'today')::date, coalesce(max(sort_order), 0) + 1, 'app' from todos
         returning id, title, planned_on`,
        { title, today }
      );
      return rows[0];
    },
  },
  {
    name: 'complete_todo',
    description: 'Marks a to-do done today, or not done again with done = false. Use the id from list_todos or get_today.',
    inputSchema: schema({ id: { type: 'string' }, done: { type: 'boolean' } }, ['id']),
    write: true,
    async run(args, owner) {
      const id = String(args.id ?? '');
      if (!UUID.test(id)) throw new Error('Unknown to-do id');
      const rows = await q(
        owner,
        `update todos set done_on = case when ($1->>'done')::boolean then ($1->>'today')::date end where id = ($1->>'id')::uuid returning id, title, done_on`,
        { id, done: args.done !== false, today: localToday() }
      );
      if (!rows.length) throw new Error('No such to-do');
      return rows[0];
    },
  },
  {
    name: 'list_trips',
    description: 'Trips (each runs from leaving home to coming back) overlapping a date range, with the main place. Defaults to the last 90 days and the next year.',
    inputSchema: schema({ from: dateProp('Start of range'), to: dateProp('End of range') }),
    async run(args, owner) {
      const today = localToday();
      return q(
        owner,
        `select t.id, t.title, t.start_on, t.end_on, t.purpose, p.name as main_place, p.city, p.country
         from trips t left join places p on p.id = t.primary_place_id
         where t.start_on <= ($1->>'to')::date and coalesce(t.end_on, t.start_on) >= ($1->>'from')::date
         order by t.start_on`,
        { from: date(args.from, addDays(today, -90)), to: date(args.to, addDays(today, 365)) }
      );
    },
  },
  {
    name: 'get_trip',
    description: 'One trip with its flights and hotels in order. Times are UTC with the local time zone alongside.',
    inputSchema: schema({ id: { type: 'string', description: 'Trip id from list_trips' } }, ['id']),
    async run(args, owner) {
      const id = String(args.id ?? '');
      if (!UUID.test(id)) throw new Error('Unknown trip id');
      const [trip, legs] = await Promise.all([
        q(owner, `select id, title, start_on, end_on, purpose, notes from trips where id = ($1->>'id')::uuid`, { id }),
        q(
          owner,
          `select l.kind, l.status, l.number, l.confirmation_code, l.starts_at, l.start_tz, l.ends_at, l.end_tz, l.address,
                  o.name as origin, d.name as destination
           from trip_legs l left join places o on o.id = l.origin_place_id left join places d on d.id = l.destination_place_id
           where l.trip_id = ($1->>'id')::uuid order by l.starts_at`,
          { id }
        ),
      ]);
      if (!trip.length) throw new Error('No such trip');
      return { ...trip[0], legs };
    },
  },
  {
    name: 'list_goals',
    description: "Goals. horizon 'week' and 'month' hold the One Thing for that week (period = its Monday) or month (period = YYYY-MM); focus marks the One Thing. Defaults to open goals.",
    inputSchema: schema({
      horizon: { type: 'string', enum: ['week', 'month', 'year', 'vision', '30d', '60d'] },
      status: { type: 'string', enum: ['open', 'hit', 'missed', 'dropped', 'any'] },
    }),
    async run(args, owner) {
      return q(
        owner,
        `select title, horizon, period, focus, track, status, due_on, target_value from goals
         where ($1->>'horizon' is null or horizon = $1->>'horizon') and ($1->>'status' = 'any' or status = $1->>'status')
         order by horizon, period desc nulls last, focus desc limit 200`,
        { horizon: typeof args.horizon === 'string' ? args.horizon : null, status: typeof args.status === 'string' ? args.status : 'open' }
      );
    },
  },
  {
    name: 'get_measurements',
    description: 'Weight (kg) readings, one per day, over a date range. Defaults to the last 30 days.',
    inputSchema: schema({ metric: { type: 'string', enum: ['weight'] }, from: dateProp('Start'), to: dateProp('End') }, ['metric']),
    async run(args, owner) {
      const slug = METRIC[args.metric as keyof typeof METRIC];
      if (!slug) throw new Error("metric is 'weight'");
      const today = localToday();
      return q(
        owner,
        `select x.measured_on, x.value, m.unit from measurements x join metrics m on m.id = x.metric_id
         where m.slug = $1->>'slug' and x.measured_on between ($1->>'from')::date and ($1->>'to')::date order by x.measured_on`,
        { slug, from: date(args.from, addDays(today, -30)), to: date(args.to, today) }
      );
    },
  },
  {
    name: 'log_weight',
    description: "Saves the day's weight in kg (one reading per day; a second one replaces the first). Convert pounds to kg first (1 lb = 0.4536 kg).",
    inputSchema: schema({ kg: { type: 'number', minimum: 30, maximum: 250 }, date: dateProp('The day') }, ['kg']),
    write: true,
    async run(args, owner) {
      return logMeasurement(owner, METRIC.weight, date(args.date, localToday()), num(args.kg, 'Weight (kg)', 30, 250));
    },
  },
  {
    name: 'get_nutrition',
    description: "What the owner ate: daily calories and protein/carbs/fat (grams) over a date range, with the daily target in effect, and for a single day every logged item by meal. Defaults to today.",
    inputSchema: schema({ from: dateProp('Start'), to: dateProp('End (defaults to the start)') }),
    async run(args, owner) {
      const from = date(args.from, localToday());
      const to = date(args.to, from);
      if (to < from) throw new Error('to is before from');
      const [days, target, items] = await Promise.all([
        q(owner, NUTRITION_DAYS, { from, to }),
        q(owner, `select starts_on, kcal, protein_g, carbs_g, fat_g from nutrition_targets where starts_on <= ($1->>'to')::date order by starts_on desc limit 1`, { to }),
        from === to
          ? q(owner, `select meal, name, servings, round(kcal) as kcal, round(protein_g) as protein_g, round(carbs_g) as carbs_g, round(fat_g) as fat_g from food_log where eaten_on = ($1->>'d')::date order by array_position(array['breakfast','lunch','dinner','snack'], meal), created_at`, { d: from })
          : Promise.resolve(null),
      ]);
      const n = days.length;
      const avg = (k: string) => (n ? Math.round(days.reduce((s, d) => s + Number(d[k] ?? 0), 0) / n) : null);
      return {
        from,
        to,
        days_logged: n,
        averages_per_logged_day: n ? { kcal: avg('kcal'), protein_g: avg('protein_g'), carbs_g: avg('carbs_g'), fat_g: avg('fat_g') } : null,
        target: target[0] ?? null,
        days,
        ...(items ? { items } : {}),
      };
    },
  },
  {
    name: 'log_food',
    description:
      "Logs food the owner ate. Give each food by name with servings; it is matched to the owner's food library (e.g. 'Oatmeal', 'Chicken salad', 'Egg, fried'). For a food not in the library, also give kcal, protein_g, carbs_g and fat_g for ONE serving and a portion (e.g. '1 bowl'); it is added to the library. If any food is unmatched and has no kcal, nothing is logged and the unmatched names come back so you can ask or estimate. Returns what was logged and the day's totals.",
    inputSchema: schema(
      {
        meal: { type: 'string', enum: [...MEALS] },
        date: dateProp('The day eaten'),
        items: {
          type: 'array',
          minItems: 1,
          maxItems: 12,
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['food'],
            properties: {
              food: { type: 'string', description: 'Food name' },
              servings: { type: 'number', minimum: 0.25, maximum: 20, description: 'Servings of the library food, or of the portion given. Default 1.' },
              portion: { type: 'string', description: 'New foods only: what one serving is, e.g. "1 bowl"' },
              kcal: { type: 'number', minimum: 0, maximum: 5000, description: 'New foods only: per serving' },
              protein_g: { type: 'number', minimum: 0, maximum: 500 },
              carbs_g: { type: 'number', minimum: 0, maximum: 500 },
              fat_g: { type: 'number', minimum: 0, maximum: 500 },
            },
          },
        },
      },
      ['meal', 'items']
    ),
    write: true,
    async run(args, owner) {
      const meal = String(args.meal ?? '');
      if (!(MEALS as readonly string[]).includes(meal)) throw new Error('meal is breakfast, lunch, dinner or snack');
      const day = date(args.date, localToday());
      const items = Array.isArray(args.items) ? (args.items as Args[]).slice(0, 12) : [];
      if (!items.length) throw new Error('Give at least one food');
      const foods = (await q(owner, `select id, name, brand, serving_qty, serving_unit, kcal, protein_g, carbs_g, fat_g, use_count, habit from foods`)) as unknown as FoodRow[];

      const plan = items.map((it) => {
        const name = String(it.food ?? '').trim().slice(0, 200);
        if (!name) throw new Error('Every item needs a food name');
        const servings = it.servings === undefined ? 1 : num(it.servings, 'servings', 0.25, 20);
        return { name, servings, it, match: matchFood(foods, name) };
      });
      const missing = plan.filter((p) => !p.match && p.it.kcal === undefined).map((p) => p.name);
      if (missing.length) {
        return { logged: [], unmatched: missing, message: `Not in the library: ${missing.join(', ')}. Give kcal, protein_g, carbs_g and fat_g per serving (and a portion) to add them, or use a library name.` };
      }

      const rows = [];
      for (const p of plan) {
        let f = p.match;
        if (!f) {
          const per = {
            kcal: num(p.it.kcal, 'kcal', 0, 5000),
            protein_g: p.it.protein_g === undefined ? 0 : num(p.it.protein_g, 'protein_g', 0, 500),
            carbs_g: p.it.carbs_g === undefined ? 0 : num(p.it.carbs_g, 'carbs_g', 0, 500),
            fat_g: p.it.fat_g === undefined ? 0 : num(p.it.fat_g, 'fat_g', 0, 500),
          };
          const unit = String(p.it.portion ?? '').trim().slice(0, 40) || 'serving';
          const created = await q(
            owner,
            `insert into foods (name, serving_qty, serving_unit, kcal, protein_g, carbs_g, fat_g, source)
             values ($1->>'name', 1, $1->>'unit', ($1->>'kcal')::numeric, ($1->>'protein_g')::numeric, ($1->>'carbs_g')::numeric, ($1->>'fat_g')::numeric, 'manual')
             returning id, name, brand, serving_qty, serving_unit, kcal, protein_g, carbs_g, fat_g, use_count, habit`,
            { name: p.name, unit, ...per }
          );
          f = created[0] as unknown as FoodRow;
          foods.push(f);
        }
        const per = { kcal: Number(f.kcal), protein_g: Number(f.protein_g ?? 0), carbs_g: Number(f.carbs_g ?? 0), fat_g: Number(f.fat_g ?? 0) };
        rows.push({ food_id: f.id, name: f.name, ...logValues(per, p.servings, toHabit(f.habit)) });
      }
      const logged = await q(
        owner,
        `insert into food_log (eaten_on, meal, food_id, name, servings, kcal, protein_g, carbs_g, fat_g, adjustment, created_via)
         select ($1->>'date')::date, $1->>'meal', r.food_id, r.name, r.servings, r.kcal, r.protein_g, r.carbs_g, r.fat_g, r.adjustment, 'assistant'
         from jsonb_to_recordset($1->'rows') as r(food_id uuid, name text, servings numeric, kcal numeric, protein_g numeric, carbs_g numeric, fat_g numeric, adjustment jsonb)
         returning name, servings, kcal, protein_g, carbs_g, fat_g, adjustment->>'note' as adjusted`,
        { date: day, meal, rows }
      );
      const totals = await q(owner, NUTRITION_DAYS, { from: day, to: day });
      return { date: day, meal, logged, day_totals: totals[0] ?? null };
    },
  },
];
