import type { Macros, Target } from '@/lib/life/nutrition';

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

// Wireframe A, top: calories left in a ring, macro bars beneath. With no
// target yet it shows what was eaten and asks for a target; it never guesses one.
export function DaySummary({ totals, target, whenLabel, earned = null }: { totals: Macros; target: Target | null; whenLabel: string; earned?: number | null }) {
  const budget = target?.kcal ? target.kcal + (earned ?? 0) : null;
  const left = budget === null ? null : budget - totals.kcal;
  const over = left !== null && left < 0;
  const r = 38;
  const c = 2 * Math.PI * r;
  const pct = budget ? Math.min(1, totals.kcal / budget) : 0;
  const macros: { key: keyof Macros; label: string; tone: string }[] = [
    { key: 'protein_g', label: 'Protein', tone: 'is-protein' },
    { key: 'carbs_g', label: 'Carbs', tone: 'is-carbs' },
    { key: 'fat_g', label: 'Fat', tone: 'is-fat' },
  ];

  return (
    <section className="life-hero life-nut-hero" aria-label="Calories and macros for the day">
      <div className="life-hero-ring">
        <svg viewBox="0 0 96 96" className={`life-ring${over ? ' is-red' : ' is-green'}`} role="img"
          aria-label={left === null ? `${fmt(totals.kcal)} kcal eaten` : over ? `${fmt(-left)} kcal over` : `${fmt(left)} kcal left`}>
          <circle cx="48" cy="48" r={r} className="life-ring-track" />
          {budget !== null && totals.kcal > 0 && <circle cx="48" cy="48" r={r} className="life-ring-fill" strokeDasharray={`${pct * c} ${c}`} transform="rotate(-90 48 48)" />}
          <text x="48" y="52" className="life-ring-n life-nut-ring-n">{fmt(left === null ? totals.kcal : Math.abs(left))}</text>
          <text x="48" y="66" className="life-ring-of">{left === null ? 'KCAL EATEN' : over ? 'KCAL OVER' : 'KCAL LEFT'}</text>
        </svg>
        <span className="life-hero-when">{whenLabel}</span>
      </div>
      <div className="life-nut-hero-body">
        {budget === null ? (
          <p className="life-nut-budget">
            Food {fmt(totals.kcal)} kcal · <a href="#target" className="life-nut-settarget">Set your daily target</a>
          </p>
        ) : (
          <p className="life-nut-budget">Budget {fmt(target!.kcal!)} · Food {fmt(totals.kcal)}{target?.earn_back_exercise ? ` · Workouts +${fmt(earned ?? 0)}` : ''}</p>
        )}
        <div className="life-nut-macros">
          {macros.map((m) => {
            const goal = target?.[m.key] ?? null;
            const v = totals[m.key];
            return (
              <div key={m.key} className="life-nut-macro">
                <span className="life-nut-macro-k">{m.label}</span>
                <span className="life-nut-track" aria-hidden>
                  <i className={`${m.tone}${goal && v > goal ? ' is-over' : ''}`} style={{ width: `${goal ? Math.min(100, (v / goal) * 100) : 0}%` }} />
                </span>
                <span className="life-nut-macro-v">
                  {fmt(v)}{goal ? ` / ${fmt(goal)}` : ''} g
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
