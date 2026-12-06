import type { DailyPoint } from '@/lib/life/metrics';

// Hand-written SVG, same tokens as components/life/charts.tsx:
// navy #04102D, blue #287BE8, magenta #D1458B, border #D4D9E0, muted #6B7280.

const fmtK = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k` : String(Math.round(v)));

// Wireframe D: one bar per day against that day's budget; over-budget days in magenta.
export function WeekBars({ days }: { days: { label: string; kcal: number | null; budget: number | null }[] }) {
  const W = 600, H = 200, top = 14, bottom = 24, left = 36, right = 8;
  const max = Math.max(1, ...days.map((d) => Math.max(d.kcal ?? 0, d.budget ?? 0))) * 1.1;
  const innerH = H - top - bottom;
  const slot = (W - left - right) / days.length;
  const y = (v: number) => top + innerH - (v / max) * innerH;
  const ticks = [0, max / 2, max].map((v) => Math.round(v / 100) * 100);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="life-nut-chart" role="img" aria-label="Calories by day against budget">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={W - right} y1={y(t)} y2={y(t)} stroke="#D4D9E0" strokeWidth="1" />
          <text x={left - 6} y={y(t) + 3} textAnchor="end" fontSize="10" fill="#6B7280">{fmtK(t)}</text>
        </g>
      ))}
      {days.map((d, i) => {
        const x = left + i * slot;
        const over = d.kcal !== null && d.budget !== null && d.kcal > d.budget;
        return (
          <g key={i}>
            {d.kcal !== null && d.kcal > 0 && (
              <rect x={x + slot * 0.2} y={y(d.kcal)} width={slot * 0.6} height={Math.max(0, innerH + top - y(d.kcal))} rx="3" fill={over ? '#D1458B' : '#287BE8'}>
                <title>{`${d.label}: ${Math.round(d.kcal)} kcal${d.budget ? ` of ${Math.round(d.budget)}` : ''}`}</title>
              </rect>
            )}
            {d.budget !== null && <line x1={x + slot * 0.08} x2={x + slot * 0.92} y1={y(d.budget)} y2={y(d.budget)} stroke="#04102D" strokeWidth="1.5" strokeDasharray="4 3" />}
            <text x={x + slot / 2} y={H - 8} textAnchor="middle" fontSize="11" fill="#6B7280">{d.label}</text>
          </g>
        );
      })}
    </svg>
  );
}

// Wireframe E: calories in (7-day average, blue, left axis) beside another
// signal (magenta, right axis), with the budget dashed.
export function TrendChart({ kcal, other, otherLabel, otherUnit, budget }: { kcal: DailyPoint[]; other: DailyPoint[]; otherLabel: string; otherUnit: string; budget: DailyPoint[] }) {
  const W = 600, H = 220, top = 14, bottom = 24, left = 40, right = 44;
  const dates = [...kcal, ...other, ...budget].map((p) => p.date).sort();
  if (!dates.length) return null;
  const t0 = Date.parse(`${dates[0]}T00:00:00Z`);
  const span = Math.max(1, Date.parse(`${dates[dates.length - 1]}T00:00:00Z`) - t0);
  const x = (d: string) => left + ((Date.parse(`${d}T00:00:00Z`) - t0) / span) * (W - left - right);
  const innerH = H - top - bottom;
  const kv = [...kcal, ...budget].map((p) => p.value);
  const kMax = Math.max(1, ...kv) * 1.08;
  const yk = (v: number) => top + innerH - (v / kMax) * innerH;
  const ov = other.map((p) => p.value);
  let oMin = Math.min(...ov), oMax = Math.max(...ov);
  if (!ov.length) { oMin = 0; oMax = 1; }
  if (oMin === oMax) { oMin -= 1; oMax += 1; }
  const pad = (oMax - oMin) * 0.15;
  oMin -= pad; oMax += pad;
  const yo = (v: number) => top + innerH - ((v - oMin) / (oMax - oMin)) * innerH;
  const path = (pts: DailyPoint[], y: (v: number) => number) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const kt = [0, kMax / 2, kMax].map((v) => Math.round(v / 100) * 100);
  const ot = [oMin + pad, (oMin + oMax) / 2, oMax - pad];
  const first = dates[0], last = dates[dates.length - 1];
  const label = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="life-nut-chart" role="img" aria-label={`Calories in, 7-day average, beside ${otherLabel}`}>
      {kt.map((t) => (
        <g key={t}>
          <line x1={left} x2={W - right} y1={yk(t)} y2={yk(t)} stroke="#D4D9E0" strokeWidth="1" />
          <text x={left - 6} y={yk(t) + 3} textAnchor="end" fontSize="10" fill="#287BE8">{fmtK(t)}</text>
        </g>
      ))}
      {other.length > 0 && ot.map((t, i) => (
        <text key={i} x={W - right + 6} y={yo(t) + 3} fontSize="10" fill="#D1458B">{Math.round(t * 10) / 10}</text>
      ))}
      {budget.length > 0 && <path d={path(budget, yk)} fill="none" stroke="#04102D" strokeWidth="1.5" strokeDasharray="5 4" />}
      {kcal.length > 0 && <path d={path(kcal, yk)} fill="none" stroke="#287BE8" strokeWidth="2.5" strokeLinejoin="round" />}
      {other.length > 1 && <path d={path(other, yo)} fill="none" stroke="#D1458B" strokeWidth="2" strokeLinejoin="round" />}
      {other.length === 1 && <circle cx={x(other[0].date)} cy={yo(other[0].value)} r="3" fill="#D1458B" />}
      <text x={left} y={H - 6} fontSize="10" fill="#6B7280">{label(first)}</text>
      <text x={W - right} y={H - 6} fontSize="10" fill="#6B7280" textAnchor="end">{label(last)}</text>
      <title>{`Blue: calories in (kcal, 7-day average). Magenta: ${otherLabel} (${otherUnit}). Dashed: budget.`}</title>
    </svg>
  );
}
