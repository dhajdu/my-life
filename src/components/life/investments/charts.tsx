import { money, signedPct, type Trend } from '@/lib/life/shared/investments-math';

// Hand-drawn SVG, like components/life/charts.tsx. Group colours are fixed to
// the holding, so the mix and the bars read as one key; they pass the
// colour-blind check in this order. Gains and losses use their own green and red.
export const GROUP_COLOR = ['#287BE8', '#D1458B', '#157A5A', '#C98A12'];
export const LONG_COLOR = '#5C6178';

export type Slice = { label: string; value: number; color: string };

export function MixDonut({ slices, total }: { slices: Slice[]; total: number | null }) {
  const sum = slices.reduce((a, s) => a + s.value, 0);
  const R = 60;
  const C = 2 * Math.PI * R;
  const arcs = slices.map((s, i) => ({ ...s, len: (s.value / sum) * C, from: (slices.slice(0, i).reduce((a, x) => a + x.value, 0) / sum) * C }));
  return (
    <div className="life-mix">
      <svg viewBox="0 0 160 160" width="170" height="170" role="img" aria-label="Portfolio mix">
        {arcs.map((a) => (
          <circle key={a.label} cx="80" cy="80" r={R} fill="none" stroke={a.color} strokeWidth="24"
            strokeDasharray={`${Math.max(0.5, a.len - (arcs.length > 1 ? 2 : 0))} ${C}`} strokeDashoffset={-a.from} transform="rotate(-90 80 80)">
            <title>{`${a.label}: ${money(a.value, 'USD', 2)} (${((a.value / sum) * 100).toFixed(1)}%)`}</title>
          </circle>
        ))}
        <text x="80" y="80" textAnchor="middle" fontSize="17" fontWeight="800" fill="#04102D">{total === null ? '—' : money(total, 'USD', 2)}</text>
        <text x="80" y="96" textAnchor="middle" fontSize="10.5" fill="#5C6178">total tracked</text>
      </svg>
      <ul>
        {slices.map((s) => (
          <li key={s.label}>
            <i style={{ background: s.color }} />
            <span>{s.label}</span>
            <span>{money(s.value, 'USD', 2)}</span>
            <b>{((s.value / sum) * 100).toFixed(1)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type SizeBar = { key: string; label: string; value: number; color: string; pct: number | null; note: string };

export function SizeBars({ bars }: { bars: SizeBar[] }) {
  const most = Math.max(...bars.map((b) => b.value));
  return (
    <ul className="life-sizes">
      {bars.map((b) => (
        <li key={b.key}>
          <span><b>{b.label}</b>{b.pct !== null && <em className={b.pct >= 0 ? 'is-up' : 'is-down'}>{signedPct(b.pct)}</em>}{b.note && <small>{b.note}</small>}</span>
          <span>{money(b.value, 'USD', 2)}</span>
          <i style={{ width: `${Math.max(1, (b.value / most) * 100)}%`, background: b.color }} />
        </li>
      ))}
    </ul>
  );
}

export function Sparkline({ trend, label }: { trend: Trend; label: string }) {
  const { points } = trend;
  const [W, H, P] = [84, 22, 3];
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const x = (i: number) => P + (i / Math.max(1, points.length - 1)) * (W - 2 * P);
  const y = (v: number) => (hi === lo ? H / 2 : H - P - ((v - lo) / (hi - lo)) * (H - 2 * P));
  const color = trend.pct >= 0 ? '#157A5A' : '#B3261E';
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <title>{label}</title>
      <polyline fill="none" stroke={color} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" points={points.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')} />
      <circle cx={x(points.length - 1)} cy={y(points[points.length - 1])} r="2.6" fill={color} />
    </svg>
  );
}
