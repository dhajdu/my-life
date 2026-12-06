import type { Metadata } from 'next';
import { requireOwner } from '@/lib/life/auth';
import { Card, Chip, EmptyState, PageHeader, buttonClass } from '@/components/life/ui';
import { addDays, formatDate, localToday } from '@/lib/life/metrics';
import { KINDS, KIND_LABEL, byExercise, getWorkouts, setText, workoutName, type Kind, type Workout } from '@/lib/life/training';

export const metadata: Metadata = { title: 'Training', robots: { index: false, follow: false } };

const TONE: Record<Kind, 'navy' | 'blue' | 'mint' | 'magenta' | 'gray'> = {
  coach_session: 'navy',
  own_session: 'blue',
  tennis: 'mint',
  pickleball: 'magenta',
  other: 'gray',
};

const SYNC_NOTE: Record<string, string> = {
  ok: 'Synced with your coaching app.',
  error: 'The sync failed. The last good data is still shown.',
  off: 'No coaching sync is set up on this install.',
};

const mondayOf = (d: string) => addDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7));

function ago(iso: string) {
  const h = Math.round((Date.now() - Date.parse(iso)) / 3_600_000);
  return h < 1 ? 'just now' : h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

function WorkoutRow({ w }: { w: Workout }) {
  const groups = byExercise(w.workout_sets);
  const meta = [w.duration_min ? `${w.duration_min} min` : null, w.session_rpe ? `RPE ${w.session_rpe}/10` : null].filter(Boolean).join(' · ');
  const head = (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-24 shrink-0 text-sm text-muted">{formatDate(w.local_date, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
      <Chip tone={TONE[w.kind]}>{KIND_LABEL[w.kind]}</Chip>
      <span className="min-w-0 flex-1 text-sm font-medium">{w.kind === 'tennis' || w.kind === 'pickleball' ? '' : workoutName(w)}</span>
      {meta && <span className="text-sm text-muted">{meta}</span>}
    </div>
  );
  if (!groups.length && !w.coach_note && !w.note) return <li className="px-4 py-3">{head}</li>;
  return (
    <li className="px-4 py-3">
      <details>
        <summary className="cursor-pointer list-none">{head}</summary>
        <div className="mt-3 space-y-1 pl-0 sm:pl-26">
          {groups.map((g) => (
            <div key={g.key} className="flex flex-wrap justify-between gap-x-4 border-b border-light-gray py-1 text-sm last:border-0">
              <span>
                {g.block && <span className="mr-2 text-muted">{g.block}</span>}
                {g.name}
              </span>
              <span className="text-muted">
                {g.planned}
                {g.sets.length > 0 && <span className="ml-2 text-body-text">done: {g.sets.map(setText).join(', ')}</span>}
              </span>
            </div>
          ))}
          {w.coach_note && <p className="pt-2 text-sm"><span className="font-semibold">Coach:</span> {w.coach_note}</p>}
          {w.note && <p className="pt-2 text-sm text-muted">{w.note}</p>}
        </div>
      </details>
    </li>
  );
}

export default async function TrainingPage({ searchParams }: { searchParams: Promise<{ sync?: string }> }) {
  const { supabase } = await requireOwner();
  const { sync } = await searchParams;
  const today = localToday();
  const since30 = addDays(today, -29);
  const [workouts, sourceRes] = await Promise.all([
    getWorkouts(supabase, addDays(today, -365)),
    supabase.from('sources').select('last_run_at, last_status').eq('slug', 'ppc').maybeSingle(),
  ]);
  const source = sourceRes.data;
  const canSync = !!process.env.PPC_DATABASE_URL;

  const last30 = workouts.filter((w) => w.local_date >= since30);
  const weeks = new Map<string, Workout[]>();
  for (const w of workouts) {
    const k = mondayOf(w.local_date);
    if (!weeks.has(k)) weeks.set(k, []);
    weeks.get(k)!.push(w);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Health"
        title="Training"
        subtitle={source?.last_run_at ? `Synced ${ago(source.last_run_at)}${source.last_status && source.last_status !== 'ok' ? ' (last run failed)' : ''}` : undefined}
        actions={canSync ? (
          <form action="/api/life/ppc/sync" method="post">
            <button className={buttonClass} type="submit">Sync now</button>
          </form>
        ) : undefined}
      />
      {sync && SYNC_NOTE[sync] && <p className="mb-4 text-sm text-muted">{SYNC_NOTE[sync]}</p>}

      <Card title={`Last 30 days · ${last30.length} ${last30.length === 1 ? 'session' : 'sessions'}`}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {KINDS.map((k) => (
            <div key={k}>
              <div className="text-2xl font-semibold">{last30.filter((w) => w.kind === k).length}</div>
              <div className="text-sm text-muted">{KIND_LABEL[k]}</div>
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-5 space-y-5">
        {workouts.length === 0 && <EmptyState>No training yet.</EmptyState>}
        {[...weeks].map(([monday, list]) => (
          <section key={monday}>
            <h2 className="mb-2 text-sm font-semibold text-muted">
              Week of {formatDate(monday, { month: 'short', day: 'numeric' })} · {list.length}
            </h2>
            <ul className="life-list">
              {list.map((w) => <WorkoutRow key={w.id} w={w} />)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
