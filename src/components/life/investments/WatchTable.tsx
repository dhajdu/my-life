import Link from 'next/link';
import { Sparkline } from './charts';
import { formatDate } from '@/lib/life/format';
import { belowAth, chartHref, highName, money, signedPct, trend, type Asset, type Price } from '@/lib/life/shared/investments-math';

const tone = (v: number) => (v >= 0 ? 'is-up' : 'is-down');

export function WatchTable({ assets, prices, today }: { assets: Asset[]; prices: Map<string, Price>; today: string }) {
  return (
    <div className="life-inv-scroll">
      <table>
        <thead>
          <tr><th>Asset</th><th className="is-num">Price</th><th>90-day trend</th><th className="is-num">Change %</th><th className="is-num">% below ATH</th></tr>
        </thead>
        <tbody>
          {assets.map((a) => {
            const q = prices.get(a.id);
            const t = q ? trend(q.history, q.price, today) : null;
            const off = q ? belowAth(q.price, q.ath) : null;
            const high = q ? highName(a.symbol, q.ath) : 'ATH';
            const since = t?.short ? `since ${formatDate(t.since, { month: 'short', day: 'numeric' })}` : null;
            return (
              <tr key={a.id}>
                <td><b><Link className="life-inv-open" href={chartHref(a.symbol)}>{a.symbol}</Link></b> <span className="life-inv-mut">{a.name}</span></td>
                <td className="is-num">{q ? money(q.price, a.currency) : '—'}</td>
                <td>
                  {t ? (
                    <span className="life-inv-trend">
                      <Sparkline trend={t} label={`${a.name}, ${since ?? '90 days'}: ${signedPct(t.pct)}`} />
                      <span className={tone(t.pct)}>{signedPct(t.pct)}</span>
                      {since && <small>{since}</small>}
                    </span>
                  ) : '—'}
                </td>
                <td className="is-num">{q && q.change_pct !== null ? <span className={tone(q.change_pct)}>{signedPct(q.change_pct)}</span> : '—'}</td>
                <td className="is-num">{off === null ? '—' : `${off.toFixed(1)}%`}{high !== 'ATH' && <small className="life-inv-high">{high}</small>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
