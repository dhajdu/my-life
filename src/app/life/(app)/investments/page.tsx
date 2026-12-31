import type { Metadata } from 'next';
import Link from 'next/link';
import { requireOwner } from '@/lib/life/auth';
import { EmptyState, PageHeader } from '@/components/life/ui';
import { GROUP_COLOR, LONG_COLOR, MixDonut, SizeBars, type SizeBar, type Slice } from '@/components/life/investments/charts';
import { InvestmentsNav } from '@/components/life/investments/InvestmentsNav';
import { AutoRefresh } from '@/components/life/investments/AutoRefresh';
import { WatchTable } from '@/components/life/investments/WatchTable';
import { formatDate } from '@/lib/life/format';
import { getAlertChecks, getInvestments } from '@/lib/life/investments';
import { localTime } from '@/lib/life/local-time';
import { pushTokens } from '@/lib/life/shared/push-tokens';
import { localToday } from '@/lib/life/metrics';
import {
  DANGER_WORD, STALE_MS, amount, chartHref, chartName, danger, dropToWipeout, marketOpen, money, signedMoney, signedPct, totals,
  accountName, byAccount, type Asset, type Position, type Price,
} from '@/lib/life/shared/investments-math';

export const metadata: Metadata = { title: 'Investments', robots: { index: false, follow: false } };

const MARK = { clear: '✓', caution: '!', danger: '▲' } as const;

const list = (names: string[], type: 'conjunction' | 'disjunction' = 'conjunction') => new Intl.ListFormat('en', { type }).format(names);

// "Stocks: market closed, last close Fri, Dec 25, 1:00 PM EST. Crypto: Mon, Dec 28, 10:15 AM EST."
function freshness(assets: Asset[], prices: Map<string, Price>, now: number): string {
  const lines: string[] = [];
  const byMarket = new Map<string, Price[]>();
  for (const a of assets) {
    const q = prices.get(a.id);
    if (!q || a.kind === 'cash') continue;
    const market = a.kind === 'crypto' ? 'Crypto' : a.currency === 'USD' ? 'US stocks' : `${a.currency} stocks`;
    byMarket.set(market, [...(byMarket.get(market) ?? []), q]);
  }
  for (const [market, qs] of byMarket) {
    if (market === 'Crypto') {
      // The oldest one, so a coin that stopped updating shows.
      const at = qs.reduce((a, q) => (q.price_at < a ? q.price_at : a), qs[0].price_at);
      lines.push(`${market}: ${now - Date.parse(at) > STALE_MS ? 'not updating, last price' : 'live,'} ${localTime(at)}.`);
    } else {
      const open = qs.some((q) => marketOpen(q, now));
      const at = qs.reduce((a, q) => (q.price_at > a ? q.price_at : a), qs[0].price_at);
      lines.push(`${market}: ${open ? 'market open, updated' : 'market closed, last close'} ${localTime(at)}.`);
    }
  }
  return lines.join(' ') || 'No prices yet.';
}


function Gain({ p }: { p: Position }) {
  if (p.gain === null) return <>—</>;
  return <span className={p.gain >= 0 ? 'is-up' : 'is-down'}>{signedMoney(p.gain)}{p.gainPct !== null && ` (${signedPct(p.gainPct)})`}</span>;
}

export default async function InvestmentsPage() {
  const { supabase, user } = await requireOwner();
  const phones = pushTokens(user.user_metadata).length;
  const [inv, alertChecked] = await Promise.all([getInvestments(supabase), getAlertChecks(supabase)]);
  const { assets, prices, positions, at } = inv;
  const today = localToday();
  const t = totals(positions);
  const stockGain = t.stocks !== null && t.stocksCost ? t.stocks - t.stocksCost : null;
  const longs = positions.filter((p) => p.kind === 'long');
  // On cross margin the exchange shows no wipeout price while the rest of the
  // account would cover the whole loss: nothing to warn about, or to count down to.
  const risky = longs.filter((p) => p.wipeout_price !== null);
  const safe = longs.filter((p) => p.wipeout_price === null);
  const accounts = byAccount(positions);
  const accountOf = (p: Position) => accounts.find((a) => a.account === p.account)!;
  // Cash and coins in an account with a long stand behind it.
  const backs = (p: Position) => (p.kind === 'cash' || p.kind === 'coin') && accountOf(p).hasLong;
  const theLongs = (p: Position) => (accountOf(p).positions.filter((x) => x.kind === 'long').length > 1 ? 'the longs' : 'the long');
  const namesOf = (ps: Position[], word: 'and' | 'or' = 'and') => list(ps.map((p) => p.asset.symbol), word === 'and' ? 'conjunction' : 'disjunction');
  const missing = [...new Set(positions.filter((p) => p.price === null).map((p) => p.asset.symbol))];
  const heldAssets = [...new Map(positions.map((p) => [p.asset.id, p.asset])).values()];

  // The mix's groups, in the order their colours were checked: stocks, cash,
  // the coins of the first account that has any, and all other coins.
  const coinAccounts = accounts.filter((a) => a.positions.some((p) => p.kind === 'coin'));
  const groupOf = (p: Position): number | null => (p.kind === 'long' ? null : p.kind === 'stock' ? 0 : p.kind === 'cash' ? 1 : p.account === coinAccounts[0].account ? 2 : 3);
  const groupLabel = (g: number) => {
    const inGroup = positions.filter((p) => groupOf(p) === g);
    const names = [...new Set(inGroup.map((p) => p.asset.symbol))].join(', ');
    if (g === 0) return 'Stocks';
    if (g === 1) return `${names} ${inGroup.every(backs) ? 'collateral' : 'cash'}`;
    return `${names} on ${list([...new Set(inGroup.map((p) => accountName(p.account)))])}`;
  };
  // The account is named where the same thing is held in two places.
  const holdingLabel = (p: Position) => (p.kind === 'long' ? `${p.asset.symbol} long` : positions.some((x) => x.id !== p.id && x.asset.id === p.asset.id) ? `${p.asset.symbol} on ${accountName(p.account)}` : p.asset.symbol);
  const setAside = (p: Position) => {
    const cash = accountOf(p).positions.filter((x) => x.kind === 'cash');
    return cash.length ? `set aside from ${list(cash.map((x) => x.asset.symbol), 'disjunction')}` : 'set aside';
  };
  const slices: Slice[] = [0, 1, 2, 3].flatMap((g) => {
    const value = positions.filter((p) => groupOf(p) === g).reduce((a, p) => a + (p.value ?? 0), 0);
    return value > 0 ? [{ label: groupLabel(g), value, color: GROUP_COLOR[g] }] : [];
  });
  const longGain = longs.reduce((a, p) => a + (p.gain ?? 0), 0);
  const bars: SizeBar[] = positions
    .filter((p) => p.value)
    .map((p) => ({
      key: p.id,
      label: holdingLabel(p),
      value: p.value!,
      color: p.kind === 'long' ? LONG_COLOR : GROUP_COLOR[groupOf(p)!],
      pct: p.gainPct,
      note: p.kind === 'long' ? setAside(p) : backs(p) ? `backs ${theLongs(p)}` : '',
    }))
    .sort((a, b) => b.value - a.value);

  const listed = (key: 'watch' | 'security') => assets.filter((a) => a.watch_list === key);

  return (
    <div className="life-inv">
      <PageHeader title="Investments" subtitle="To change a position, tell Claude what you bought, sold or closed." actions={<InvestmentsNav current="overview" />} />
      <AutoRefresh key={at} at={at} />

      {!positions.length ? (
        <EmptyState>No positions yet. Ask your AI agent to add what you own, following docs/investments.md.</EmptyState>
      ) : (
        <>
          <div className="life-inv-kpis">
            <section className="life-card"><h2>Total tracked</h2><b>{t.total === null ? '—' : money(t.total, 'USD', 2)}</b><p>{((s) => s.charAt(0).toUpperCase() + s.slice(1))(list([t.has.stocks && 'stocks', t.has.crypto && 'crypto', t.has.cash && 'cash'].filter((x) => x !== false)))}</p></section>
            {t.has.stocks && <section className="life-card">
              <h2>Stocks</h2>
              <b>{t.stocks === null ? '—' : money(t.stocks, 'USD', 2)}</b>
              <p>{stockGain !== null && <span className={stockGain >= 0 ? 'is-up' : 'is-down'}>{signedMoney(stockGain)} ({signedPct((stockGain / t.stocksCost!) * 100)})</span>} {t.stocksCost !== null && `on ${money(t.stocksCost, 'USD', 2)}`}</p>
            </section>}
            {t.has.crypto && <section className="life-card">
              <h2>Crypto equity</h2>
              <b>{t.crypto === null ? '—' : money(t.crypto, 'USD', 2)}</b>
              <p>{t.cryptoBy.map((c) => `${c.name} ${c.value === null ? '—' : money(c.value, 'USD', 2)}`).join(', ')}</p>
            </section>}
            {t.has.cash && <section className="life-card">
              <h2>Cash</h2>
              <b>{t.cash === null ? '—' : money(t.cash, 'USD', 2)}</b>
              <p>In accounts without crypto</p>
            </section>}
            {risky.map((p) => {
              const d = p.price === null ? null : danger(p.price, p.caution_below!, p.danger_below!);
              return (
                <section key={p.id} className="life-card">
                  <h2>{p.asset.symbol} margin status</h2>
                  <b className={d ? `is-${d}` : undefined}>{d ? `${MARK[d]} ${DANGER_WORD[d]}` : '—'}</b>
                  <p>{p.price === null ? 'No price' : `A ${dropToWipeout(p.price, p.wipeout_price!).toFixed(1)}% drop would hit the ${p.wipeout_checked_on ? '' : 'estimated '}${money(p.wipeout_price!)} wipeout price`}</p>
                </section>
              );
            })}
          </div>

          {missing.length > 0 && <p className="life-inv-warn">No price for {missing.join(', ')}, so any total that needs it shows a dash.</p>}

          {risky.map((p) => {
            if (p.price === null) return null;
            const sym = p.asset.symbol;
            const { name, value: equity } = accountOf(p);
            const d = danger(p.price, p.caution_below!, p.danger_below!);
            const q = prices.get(p.asset.id)!;
            const old = at - Date.parse(q.price_at) > STALE_MS;
            const checked = alertChecked.get(p.id);
            return (
              <div key={p.id} className={`life-inv-banner is-${d}`} role={d === 'clear' ? undefined : 'alert'}>
                <p>
                  <strong>{MARK[d]} {DANGER_WORD[d]}.</strong>{' '}
                  {p.price <= p.wipeout_price!
                    ? `${sym} is at ${money(p.price)}, at or below the ${money(p.wipeout_price!)} wipeout price. ${name} may already have closed your ${amount(p.quantity)} ${sym} long.`
                    : `${sym} is at ${money(p.price)}; it would have to drop ${dropToWipeout(p.price, p.wipeout_price!).toFixed(1)}% to wipe out your ${amount(p.quantity)} ${sym} long (${money(p.price * p.quantity, 'USD', 2)} bet backed by ${equity === null ? 'an unknown amount of' : money(equity, 'USD', 2)} ${name} equity).`}{' '}
                  Caution zone starts below {money(p.caution_below!, 'USD', 0)}; the red danger flag triggers below {money(p.danger_below!, 'USD', 0)}.
                </p>
                {old && <p><strong>This price is old: {localTime(q.price_at)}.</strong> Check {name}.</p>}
                <small>
                  {p.wipeout_checked_on ? `Wipeout price copied from ${name} on ${formatDate(p.wipeout_checked_on, { month: 'short', day: 'numeric' })}.` : <strong>The wipeout price is an estimate after your last trade. Check {name} for the real one.</strong>} It moves with your collateral.{' '}
                  {!phones ? 'iPhone alerts are off: open the My Life app and allow notifications.' : checked ? `iPhone alert last checked ${localTime(checked)}.` : 'iPhone alert has not run yet.'}
                </small>
              </div>
            );
          })}

          {accounts.map((a) => {
            const [calm, near] = [safe, risky].map((ps) => ps.filter((p) => p.account === a.account));
            return calm.length > 0 && (
              <p key={a.account} className="life-inv-note">
                {a.name} shows no wipeout price for your {namesOf(calm)} {calm.length > 1 ? 'longs' : 'long'}.{near.length > 0 && ` ${calm.length > 1 ? 'They share' : 'It shares'} one balance with your ${namesOf(near)} long, so a fall in ${namesOf(calm, 'or')} raises the ${namesOf(near)} wipeout price.`}
              </p>
            );
          })}

          <div className="life-inv-two">
            <section className="life-card">
              <h2 className="life-card-title">Portfolio mix</h2>
              {slices.length > 0 && <MixDonut slices={slices} total={t.total} />}
              {longs.length > 0 && Math.abs(longGain) >= 0.005 && t.total !== null && (
                <p className="life-inv-note">Slices add up to {money(slices.reduce((a, s) => a + s.value, 0), 'USD', 2)}. The total is {money(Math.abs(longGain), 'USD', 2)} {longGain < 0 ? 'lower' : 'higher'} because the {namesOf(longs)} {longs.length > 1 ? 'longs are' : 'long is'} {longGain < 0 ? 'down' : 'up'} that much.</p>
              )}
            </section>
            <section className="life-card">
              <h2 className="life-card-title">Position size</h2>
              {bars.length > 0 && <SizeBars bars={bars} />}
            </section>
          </div>

          <section className="life-card">
            <h2 className="life-card-title">Positions</h2>
            <div className="life-inv-scroll">
              <table>
                <thead><tr><th>Position</th><th className="is-num">Entry</th><th className="is-num">Price</th><th className="is-num">Value</th><th className="is-num">P&amp;L</th></tr></thead>
                {accounts.map(({ account, name, positions: rows }) => {
                  return (
                    <tbody key={account}>
                      <tr className="life-inv-group"><th colSpan={5} scope="rowgroup">{name}</th></tr>
                      {rows.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <b>{p.kind === 'cash' ? p.asset.symbol : <Link className="life-inv-open" href={chartHref(chartName(p))}>{p.kind === 'long' ? `${p.asset.symbol} long${p.leverage ? `, ${amount(p.leverage)}x` : ''}` : p.asset.symbol}</Link>}</b> <span className="life-inv-mut">{p.asset.name}</span>
                            <small>
                              {amount(p.quantity)} {p.kind === 'stock' ? (p.quantity === 1 ? 'share' : 'shares') : p.asset.symbol}
                              {p.kind === 'long' && `, breaks even at ${p.breakeven_price ? money(p.breakeven_price) : '—'}, ${p.wipeout_price === null ? `no wipeout price on ${name}` : `wiped out at ${p.wipeout_checked_on ? '' : 'about '}${money(p.wipeout_price)}`}`}
                              {backs(p) && `, backs ${theLongs(p)}`}
                            </small>
                          </td>
                          <td className="is-num">{p.kind === 'cash' ? '$1.00' : p.entry_price === null ? '—' : money(p.entry_price)}</td>
                          <td className="is-num">{p.price === null ? '—' : money(p.price)}</td>
                          <td className="is-num">{p.value === null ? '—' : money(p.value, 'USD', 2)}{p.kind === 'long' && <small>set aside</small>}</td>
                          <td className="is-num"><Gain p={p} /></td>
                        </tr>
                      ))}
                    </tbody>
                  );
                })}
              </table>
            </div>
            {longs.length > 0 && <p className="life-inv-note">P&amp;L on {longs.length > 1 ? 'the longs' : 'the long'} is price only. It leaves out the funding fees charged every 8 hours. Its % is of the full bet, not of the money set aside.</p>}
          </section>
          <p className="life-inv-fresh">{freshness(heldAssets, prices, at)}</p>
        </>
      )}

      {([['watch', 'Watch List'], ['security', 'Second Watch List']] as const).filter(([key]) => listed(key).length).map(([key, title]) => (
        <section key={key} className="life-inv-section">
          <h2>{title}</h2>
          <p className="life-inv-fresh">{freshness(listed(key), prices, at)}</p>
          <div className="life-card"><WatchTable assets={listed(key)} prices={prices} today={today} /></div>
        </section>
      ))}
      <p className="life-inv-fresh">Change % is since the previous close for stocks and over 24 hours for crypto. ATH is the all-time high. Prices from Yahoo Finance and <a href="https://www.coingecko.com" target="_blank" rel="noreferrer">CoinGecko</a>.</p>

    </div>
  );
}
