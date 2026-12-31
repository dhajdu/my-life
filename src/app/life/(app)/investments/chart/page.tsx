import type { Metadata } from 'next';
import { requireOwner } from '@/lib/life/auth';
import { EmptyState, PageHeader } from '@/components/life/ui';
import { AutoRefresh } from '@/components/life/investments/AutoRefresh';
import { ChartLoader } from '@/components/life/investments/ChartLoader';
import { InvestmentsNav } from '@/components/life/investments/InvestmentsNav';
import type { ChartName } from '@/components/life/investments/ChartDesk';
import { getDrawings, getInvestments } from '@/lib/life/investments';
import { amount, chartName } from '@/lib/life/shared/investments-math';

export const metadata: Metadata = { title: 'Chart', robots: { index: false, follow: false } };

// Plan: docs/plans/investment-charts.html. View only: trades happen on the exchange.
export default async function ChartPage({ searchParams }: { searchParams: Promise<{ name?: string | string[] }> }) {
  const { supabase } = await requireOwner();
  const [{ assets, prices, positions, at }, drawings, { name }] = await Promise.all([getInvestments(supabase), getDrawings(supabase), searchParams]);

  const names: ChartName[] = [];
  for (const p of positions) {
    if (p.kind === 'cash') continue;
    const key = chartName(p);
    const q = prices.get(p.asset.id);
    const entry = p.entry_price === null ? [] : [{ label: 'Entry' as const, price: p.entry_price }];
    const same = names.find((n) => n.key === key);
    if (same) {
      // One coin held in two places: one chart, both entries.
      same.sub = 'In 2 accounts';
      same.levels.push(...entry);
      continue;
    }
    names.push({
      key,
      group: p.kind === 'long' ? 'Futures' : p.kind === 'coin' ? 'Crypto' : 'Stocks',
      assetId: p.asset.id,
      symbol: p.asset.symbol,
      label: p.kind === 'long' ? `${p.asset.symbol} long` : p.asset.symbol,
      sub: p.kind === 'long' ? (p.leverage ? `${amount(p.leverage)}x` : 'Futures') : `${amount(p.quantity)} ${p.kind === 'stock' ? (p.quantity === 1 ? 'share' : 'shares') : p.asset.symbol}`,
      currency: p.asset.currency,
      price: q?.price ?? null,
      changePct: q?.change_pct ?? null,
      ath: q?.ath ?? null,
      bybit: p.kind === 'long' ? `${p.asset.symbol}USDT` : null,
      levels: [
        ...entry,
        ...(p.stop_price ? [{ label: 'Stop' as const, price: p.stop_price }] : []),
        ...(p.wipeout_price ? [{ label: 'Liq.' as const, price: p.wipeout_price, estimate: !p.wipeout_checked_on }] : []),
      ],
    });
  }
  const held = new Set(positions.map((p) => p.asset.id));
  for (const a of assets) {
    if (!a.watch_list || held.has(a.id)) continue;
    const q = prices.get(a.id);
    names.push({ key: a.symbol, group: 'Watching', assetId: a.id, symbol: a.symbol, label: a.symbol, sub: a.name, currency: a.currency, price: q?.price ?? null, changePct: q?.change_pct ?? null, ath: q?.ath ?? null, bybit: null, levels: [] });
  }
  const order = ['Futures', 'Crypto', 'Stocks', 'Watching'];
  names.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));

  // A name I hold only as a long still opens from the watch list, on the long's chart.
  const wanted = names.find((n) => n.key === name) ?? names.find((n) => n.assetId === assets.find((a) => a.symbol === name)?.id);

  return (
    <div className="life-inv">
      <PageHeader title="Chart" subtitle="View only. After a trade, tell Claude what changed." actions={<InvestmentsNav current="chart" />} />
      {names.length ? (
        <>
          <ChartLoader names={names} start={(wanted ?? names[0]).key} positions={positions} drawings={drawings} at={at} />
          <AutoRefresh at={at} />
          <p className="life-inv-fresh">Candles from Bybit for futures and Yahoo Finance for the rest. Times are in your browser&apos;s time zone. Charts by <a href="https://www.tradingview.com/" target="_blank" rel="noreferrer">TradingView</a> Lightweight Charts™, Copyright © 2026 TradingView, Inc.</p>
        </>
      ) : (
        <EmptyState>Nothing to chart yet.</EmptyState>
      )}
    </div>
  );
}
