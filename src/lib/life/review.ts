import 'server-only';
import { claude, claudeConfigured } from '@/lib/life/claude';
import { getOwnerId, lifeAdmin, startRun } from './supabase-admin';
import { ownerFirstName } from './profile';
import {
  countEntriesByMonth,
  currentPeriod,
  getAreas,
  getMetricSummaries,
  getMetrics,
  goalHit,
  localToday,
  metricValueForMonth,
  nightsInRange,
  periodEnd,
  periodLabel,
  periodStart,
  shiftPeriod,
  summarizeCounts,
  tripsOverlapping,
  type CountSummary,
  type MetricDef,
} from './metrics';

// ===== Shapes =====

export type AutoSummaryMetric = {
  slug: string;
  name: string;
  area: string;
  unit: string | null;
  aggregation: string;
  direction: string;
  value: number | null;
  prev: number | null;
  avg12: number | null;
};

export type AutoSummary = {
  generated_at?: string;
  period?: string;
  metrics?: AutoSummaryMetric[];
  journal?: CountSummary;
  places?: { trips: { id: string; title: string; start_on: string; end_on: string | null }[]; nights_away: number };
  records?: { area: string; title: string; kind: string; started_on: string | null }[];
  goals_checked?: { id: string; title: string; status: 'hit' | 'missed'; value: number; target: number }[];
};

// ===== EO update =====
// The review is the owner's monthly forum update, in the EO forum format:
// MERPS (one word each), struggle, success, then four written updates.

export const EO_MERPS = [
  ['mental', 'Mental'],
  ['emotional', 'Emotional'],
  ['relationship', 'Relationship'],
  ['physical', 'Physical'],
  ['spiritual', 'Spiritual'],
] as const;
export const EO_SECTIONS = [
  ['business', 'Business'],
  ['family', 'Family & Friends'],
  ['personal', 'Personal'],
  ['community', 'Community'],
] as const;

export type EoMerp = (typeof EO_MERPS)[number][0];
export type EoSectionKey = (typeof EO_SECTIONS)[number][0];
export type EoSection = { feelings: string; headline: string; impact: string };
export const GOAL_STATUSES = ['green', 'yellow', 'red'] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];
export type EoUpdate = {
  merps?: Partial<Record<EoMerp, string>>;
  struggle?: string;
  success?: string;
  updates?: Partial<Record<EoSectionKey, EoSection>>;
  last_goals?: { title: string; status: GoalStatus | '' }[]; // last month's 30 day goals, rated
  next_goals?: { personal?: string; business?: string }; // one of each for the next 30 days
  since?: string; // drafted from what came after this month's forum update (its date)
  drafted_at?: string;
  edited_at?: string;
};

// ===== Period helpers (the owner's time zone, LIFE_TIME_ZONE) =====

export function previousPeriodLocal(now = new Date()): string {
  return shiftPeriod(currentPeriod(now), -1);
}

export function isFirstOfMonthLocal(now = new Date()): boolean {
  return localToday(now).endsWith('-01');
}

// ===== EO markdown =====

export function renderEoMarkdown(eo: EoUpdate): string {
  const lines: string[] = ['### Merps', ''];
  for (const [key, label] of EO_MERPS) lines.push(`${label}: ${eo.merps?.[key] ?? ''}`.trimEnd());
  lines.push('', `Struggle: ${eo.struggle ?? ''}`.trimEnd(), '', `Success: ${eo.success ?? ''}`.trimEnd(), '', '## Updates', '');
  for (const [key, label] of EO_SECTIONS) {
    const u = eo.updates?.[key];
    lines.push(`**${label}**`, '', `**Feelings:** ${u?.feelings ?? ''}`.trimEnd(), '', `**Headline:** ${u?.headline ?? ''}`.trimEnd(), '', '**Impact:**', '');
    if (u?.impact) lines.push(u.impact, '');
  }
  const dot = { green: '🟢', yellow: '🟡', red: '🔴', '': '⚪' } as const;
  lines.push('## Last 30 day goals', '');
  lines.push(...(eo.last_goals?.length ? eo.last_goals.map((g) => `- ${dot[g.status]} ${g.title}`) : ['-']), '');
  lines.push('## Next 30 day goals', '');
  lines.push(`- Personal: ${eo.next_goals?.personal ?? ''}`.trimEnd(), `- Business: ${eo.next_goals?.business ?? ''}`.trimEnd(), '');
  return lines.join('\n').trimEnd() + '\n';
}

// ===== Claude month-review draft =====
// The month-end review (`month_reviews`): graded on the month's goals and how much
// got done, with health first. The EO forum update is written by hand on forum days,
// so the cron never drafts it; past forum updates are only read as material.

type MonthReviewDraft = {
  headline: string;
  summary: string;
  grade_health: string;
  grade_business: string;
  health_md: string;
  business_md: string;
  moves_md: string;
  numbers: string[];
  closing: string;
};

async function draftMonthReview(period: string, material: string, example: string | null): Promise<MonthReviewDraft | null> {
  if (!claudeConfigured() || !material.trim()) return null;
  const client = await claude();
  const str = { type: 'string' };
  const response = await client.beta.messages.create({
    model: 'claude-sonnet-5-5',
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: {
      effort: 'medium',
      format: {
        type: 'json_schema',
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['headline', 'summary', 'grade_health', 'grade_business', 'health_md', 'business_md', 'moves_md', 'numbers', 'closing'],
          properties: {
            headline: str,
            summary: str,
            grade_health: str,
            grade_business: str,
            health_md: str,
            business_md: str,
            moves_md: str,
            numbers: { type: 'array', items: str },
            closing: str,
          },
        },
      },
    },
    system:
      `You draft the month-end review for its one author${ownerFirstName() ? `, ${ownerFirstName()},` : ''} from their own data. ` +
      'The review is an evaluation of the month: did they hit the goals they set (monthly and weekly goals, health and business), ' +
      'how productive were they (to-dos done, done on the planned day, what is still open), and what the numbers say. ' +
      'Write in their voice, first person, plain and honest, matching the example review. ' +
      'headline: one line, no period, no colon. summary: two sentences. Grades: a letter grade with optional + or -, health and business separately. ' +
      'health_md: a markdown table of the health goals with result and ✅/🟡/❌, then a short table of the key numbers against last month, then "**The read:**" in two to four sentences. ' +
      'business_md: a markdown table of the business goals with result and ✅/🟡/❌, then an "**Output**" list on to-dos done and still open, then "**The pattern.**" in two or three sentences. ' +
      'moves_md: a numbered markdown list using "1." for every item, health moves first, each marked 🏋️, built from next month\'s goals where they exist. ' +
      'numbers: four to six short targets for next month. closing: one or two questions to sit with. ' +
      'Forum updates and journal entries are context for why things happened, not the thing being graded. ' +
      'Use only facts in the material. Never invent numbers, names or events. Do not use em dashes.',
    messages: [
      {
        role: 'user',
        content:
          (example ? `<example_review>\n${example}\n</example_review>\n\n` : '') +
          `<month name="${periodLabel(period)}">\n${material}\n</month>\n\nDraft the review for ${periodLabel(period)}.`,
      },
    ],
  });

  if (response.stop_reason === 'refusal') return null;
  const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  try {
    return JSON.parse(text) as MonthReviewDraft;
  } catch {
    return null;
  }
}

// ===== Draft builder (W6) =====

export type DraftResult = {
  period: string;
  reviewId: string | null;
  action: 'inserted' | 'skipped_exists' | 'not_drafted';
  drafted: boolean;
  goalsChecked: number;
};

// `force` redrafts the month review even if one already exists.
export async function buildReviewDraft(period: string, opts: { force?: boolean } = {}): Promise<DraftResult> {
  const finish = await startRun('review');
  try {
    const result = await build(period, opts.force ?? false);
    await finish({ itemsIn: 1, itemsOut: result.drafted ? 1 : 0, error: result.action === 'not_drafted' ? 'Month review draft failed' : undefined });
    return result;
  } catch (e) {
    await finish({ error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

type Todo = { title: string; added_on: string; done_on: string | null; dropped_on: string | null; planned_on: string | null };

async function build(period: string, force: boolean): Promise<DraftResult> {
  const db = lifeAdmin;
  const owner = await getOwnerId();
  const from = periodStart(period);
  const to = periodEnd(period);
  const next = shiftPeriod(period, 1);

  const [areas, metrics] = await Promise.all([getAreas(db), getMetrics(db)]);
  const areaSlug = new Map(areas.map((a) => [a.id, a.slug]));

  const [summaries, trips, journalCounts, entriesRes, recordsRes, goalsRes, todosRes, prevRes, existingRes] = await Promise.all([
    getMetricSummaries(db, metrics, period),
    tripsOverlapping(db, from, to),
    countEntriesByMonth(db, 'journal', shiftPeriod(period, -12), period),
    db
      .from('entries')
      .select('area_id, kind, entry_date, title, body_md')
      .in('kind', ['journal', 'eo_update', 'learning', 'presentation', 'note'])
      .gte('entry_date', from)
      .lte('entry_date', to)
      .order('entry_date'),
    db.from('records').select('area_id, kind, title, started_on').gte('started_on', from).lte('started_on', to).order('started_on'),
    db.from('goals').select('title, horizon, period, due_on, status, track').neq('horizon', 'vision').neq('status', 'dropped').gte('due_on', from).order('due_on'),
    db
      .from('todos')
      .select('title, added_on, done_on, dropped_on, planned_on')
      .or(`and(done_on.gte.${from},done_on.lte.${to}),and(added_on.gte.${from},added_on.lte.${to}),and(planned_on.gte.${from},planned_on.lte.${to})`)
      .limit(5000),
    db.from('month_reviews').select('period, headline, health_md, business_md, moves_md, numbers').eq('owner_id', owner).lt('period', period).order('period', { ascending: false }).limit(1).maybeSingle(),
    db.from('month_reviews').select('id').eq('owner_id', owner).eq('period', period).maybeSingle(),
  ]);
  for (const r of [entriesRes, recordsRes, goalsRes, todosRes, prevRes, existingRes]) if (r.error) throw new Error(r.error.message);

  const entries = (entriesRes.data ?? []) as { area_id: string | null; kind: string; entry_date: string; title: string | null; body_md: string }[];
  const records = (recordsRes.data ?? []) as { area_id: string; kind: string; title: string; started_on: string | null }[];
  const nightsAway = trips.reduce((n, t) => n + nightsInRange(t, from, to), 0);
  const goalsChecked = await checkDueGoals(to, metrics);

  // Snapshot of the month's numbers, kept on `reviews` for the review page's material card.
  const autoSummary: AutoSummary = {
    generated_at: new Date().toISOString(),
    period,
    metrics: summaries.map((s) => ({
      slug: s.metric.slug,
      name: s.metric.name,
      area: areaSlug.get(s.metric.area_id) ?? '',
      unit: s.metric.unit,
      aggregation: s.metric.aggregation,
      direction: s.metric.direction,
      value: s.value,
      prev: s.prev,
      avg12: s.avg12,
    })),
    journal: summarizeCounts(journalCounts, period),
    places: { trips: trips.map(({ id, title, start_on, end_on }) => ({ id, title, start_on, end_on })), nights_away: nightsAway },
    records: records.map((r) => ({ area: areaSlug.get(r.area_id) ?? '', title: r.title, kind: r.kind, started_on: r.started_on })),
    goals_checked: goalsChecked,
  };
  const { data: snap, error: snapErr } = await db.from('reviews').select('id, auto_summary').eq('owner_id', owner).eq('period', period).maybeSingle();
  if (snapErr) throw new Error(snapErr.message);
  const { error: autoErr } = snap
    ? await db.from('reviews').update({ auto_summary: { ...((snap.auto_summary as object) ?? {}), ...autoSummary } }).eq('id', snap.id)
    : await db.from('reviews').insert({ owner_id: owner, period, status: 'draft', auto_summary: autoSummary });
  if (autoErr) throw new Error(autoErr.message);

  const existingId = (existingRes.data as { id: string } | null)?.id ?? null;
  const base = { period, reviewId: existingId, goalsChecked: goalsChecked.length };
  // Never overwrite a review the owner has started, unless asked to.
  if (existingId && !force) return { ...base, drafted: false, action: 'skipped_exists' };

  // To-dos: what got done, on the planned day or not, and what was left open.
  const inMonth = (d: string | null) => !!d && d >= from && d <= to;
  const todos = (todosRes.data ?? []) as Todo[];
  const done = todos.filter((t) => inMonth(t.done_on));
  const planned = todos.filter((t) => inMonth(t.planned_on));
  const onPlan = planned.filter((t) => t.done_on && t.done_on <= t.planned_on!).length;
  const stillOpen = todos.filter((t) => inMonth(t.added_on) && !t.done_on && !t.dropped_on);
  const shipped = done.filter((t) => /^[^:]{2,40}: /.test(t.title) && /\(#\d+\)|^[A-Z][\w ]+: (feat|fix|chore|docs)/.test(t.title)).length;

  const numbers = summaries
    .filter((s) => s.value !== null)
    .map((s) => `${s.metric.name}: ${Math.round(s.value! * 10) / 10}${s.metric.unit ? ` ${s.metric.unit}` : ''}${s.prev !== null ? ` (last month ${Math.round(s.prev * 10) / 10})` : ''}`);
  // Nutrition: how many days had food logged (the averages above are per logged day).
  const { data: foodDays } = await db.from('food_log').select('eaten_on').eq('owner_id', owner).gte('eaten_on', from).lte('eaten_on', to).limit(5000);
  const loggedDays = new Set((foodDays ?? []).map((r) => r.eaten_on as string)).size;
  if (loggedDays) numbers.push(`Days with food logged: ${loggedDays} of ${Number(to.slice(8, 10))}`);
  const goals = (goalsRes.data ?? []) as { title: string; horizon: string; period: string | null; due_on: string; status: string; track: string | null }[];
  const prev = prevRes.data as { period: string; headline: string | null; health_md: string; business_md: string; moves_md: string; numbers: string[] } | null;

  const material = [
    goals.length
      ? `<goals>\n${goals
          .filter((g) => g.due_on <= periodEnd(next))
          .map((g) => `${g.horizon} ${g.period ?? ''} due ${g.due_on} [${g.track ?? ''}] status=${g.status}: ${g.title}`)
          .join('\n')}\n</goals>`
      : '',
    prev ? `<last_month_moves period="${prev.period}">\n${prev.moves_md}\nTargets: ${prev.numbers.join('; ')}\n</last_month_moves>` : '',
    `<todos>\nDone this month: ${done.length} (about ${shipped} of them are shipped code PRs logged automatically)\nPlanned for a day this month: ${planned.length}, done on or before that day: ${onPlan}\nAdded this month and still open: ${stillOpen.length}\nDone: ${done.map((t) => t.title.slice(0, 80)).join('; ').slice(0, 8000)}\nStill open: ${stillOpen.map((t) => t.title.slice(0, 80)).join('; ').slice(0, 3000)}\n</todos>`,
    numbers.length ? `<numbers>\n${numbers.join('\n')}\n</numbers>` : '',
    trips.length ? `<trips>\n${trips.map((t) => `${t.start_on} to ${t.end_on ?? 'open'}: ${t.title} (${t.purpose})`).join('\n')}\n</trips>` : '',
    records.length ? `<records>\n${records.map((r) => `${r.started_on ?? ''} ${r.kind}: ${r.title}`).join('\n')}\n</records>` : '',
    ...entries.map((e) => `<${e.kind} date="${e.entry_date}" area="${(e.area_id && areaSlug.get(e.area_id)) || ''}">\n${e.title ?? ''}\n${e.body_md.slice(0, 3000)}\n</${e.kind}>`),
  ]
    .filter(Boolean)
    .join('\n\n');

  const example = prev ? `${prev.headline ?? ''}\n\n${prev.health_md}\n\n${prev.business_md}` : null;
  const draft = await draftMonthReview(period, material, example);
  if (!draft) return { ...base, drafted: false, action: 'not_drafted' };

  const row = {
    owner_id: owner,
    period,
    headline: draft.headline.slice(0, 200),
    summary: draft.summary.slice(0, 1000),
    grade_health: draft.grade_health.slice(0, 3),
    grade_business: draft.grade_business.slice(0, 3),
    health_md: draft.health_md,
    business_md: draft.business_md,
    moves_md: draft.moves_md,
    numbers: draft.numbers.slice(0, 12),
    closing: draft.closing.slice(0, 300),
    status: 'draft',
  };
  const { data, error } = await db.from('month_reviews').upsert(row, { onConflict: 'owner_id,period' }).select('id').single();
  if (error) throw new Error(error.message);

  if (!existingId) {
    // A new draft needs the owner: put it on today's to-do list, at the end of today's items.
    const today = localToday();
    const { data: last } = await db.from('todos').select('sort_order').eq('owner_id', owner).order('sort_order', { ascending: false }).limit(1);
    const { error: todoErr } = await db.from('todos').insert({
      owner_id: owner,
      title: `Read and edit the ${periodLabel(period, 'long')} review`,
      added_on: today,
      planned_on: today,
      sort_order: (last?.[0]?.sort_order ?? 0) + 1,
    });
    if (todoErr) throw new Error(todoErr.message);
  }
  return { ...base, reviewId: data.id as string, drafted: true, action: 'inserted' };
}

// Open goals due on or before `asOf` with a metric and target: hit or missed
// from the metric's value in the month the goal was due.
async function checkDueGoals(asOf: string, metrics: MetricDef[]) {
  const { data, error } = await lifeAdmin
    .from('goals')
    .select('id, title, metric_id, target_value, due_on')
    .eq('status', 'open')
    .lte('due_on', asOf)
    .not('metric_id', 'is', null)
    .not('target_value', 'is', null);
  if (error) throw new Error(error.message);

  const byId = new Map(metrics.map((m) => [m.id, m]));
  const out: NonNullable<AutoSummary['goals_checked']> = [];
  for (const g of (data ?? []) as { id: string; title: string; metric_id: string; target_value: number; due_on: string }[]) {
    const metric = byId.get(g.metric_id);
    if (!metric) continue;
    const value = await metricValueForMonth(lifeAdmin, metric, g.due_on.slice(0, 7));
    if (value === null) continue; // no data: leave open for the owner to decide
    const target = Number(g.target_value);
    const status = goalHit(metric.direction, value, target) ? 'hit' : 'missed';
    const { error: upErr } = await lifeAdmin.from('goals').update({ status }).eq('id', g.id).eq('status', 'open');
    if (upErr) throw new Error(upErr.message);
    out.push({ id: g.id, title: g.title, status, value, target });
  }
  return out;
}
