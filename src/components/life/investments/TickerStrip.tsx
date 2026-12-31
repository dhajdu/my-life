import Link from 'next/link';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getInvestments } from '@/lib/life/investments';
import { localTime } from '@/lib/life/local-time';
import { DANGER_WORD, STALE_MS, danger, money } from '@/lib/life/shared/investments-math';

// What I hold, at the top of Today: prices and the day's move, never balances.
// Cash is left out because its price does not move, and a name held twice (a
// coin and a long on it) shows once.
export function TickerFallback() {
  return <div className="life-ticker is-loading" aria-hidden />;
}

export async function TickerStrip({ supabase }: { supabase: SupabaseClient }) {
  const inv = await getInvestments(supabase).catch((e) => {
    // The journal matters more than the strip: without prices, it hides.
    console.error('TickerStrip', e);
    return null;
  });
  if (!inv) return null;
  const held = [...new Map(inv.positions.filter((p) => p.asset.kind !== 'cash').map((p) => [p.asset.id, p.asset])).values()];
  if (!held.length) return null;
  const longs = inv.positions.filter((p) => p.kind === 'long' && p.price !== null && p.wipeout_price !== null);

  return (
    <Link href="/life/investments" className="life-ticker" aria-label="My investments: prices and the day's change">
      {longs.map((p) => {
        const d = danger(p.price!, p.caution_below!, p.danger_below!);
        const old = inv.at - Date.parse(inv.prices.get(p.asset.id)!.price_at) > STALE_MS;
        return <span key={p.id} className={`life-ticker-danger is-${d}`}>{p.asset.symbol} long: {DANGER_WORD[d]}{old && ' (old price)'}</span>;
      })}
      {held.map((a) => {
        const q = inv.prices.get(a.id);
        if (!q) return <span key={a.id}><b>{a.symbol}</b> no price</span>;
        const c = q.change_pct;
        return (
          <span key={a.id} title={`${a.name}, ${localTime(q.price_at)}`}>
            <b>{a.symbol}</b> {money(q.price, a.currency)}{' '}
            {c !== null && <em className={c >= 0 ? 'is-up' : 'is-down'}>{c >= 0 ? '▲' : '▼'} {Math.abs(c).toFixed(1)}%</em>}
          </span>
        );
      })}
    </Link>
  );
}
