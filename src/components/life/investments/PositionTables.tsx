'use client';

import { useState } from 'react';
import { formatDate } from '@/lib/life/format';
import { plain } from '@/lib/life/shared/candles';
import { accountName, amount, chartName, signedPct, type Position } from '@/lib/life/shared/investments-math';
import type { Tick } from './useMarket';

const DASH = '––';
const money = (v: number | null) => (v === null ? DASH : plain(v));
const two = (v: number | null) => (v === null ? DASH : plain(v, 2));

function Gain({ gain, pct }: { gain: number | null; pct: number | null }) {
  if (gain === null) return <>{DASH}</>;
  return <span className={gain >= 0 ? 'is-up' : 'is-down'}>{gain >= 0 ? '+' : ''}{plain(gain, 2)}{pct !== null && ` (${signedPct(pct)})`}</span>;
}

/** When a number was copied from the exchange. One with no date is worked out here, until the next copy. */
const Copied = ({ on, value }: { on: string | null; value: number | null }) => (value === null ? null : <small>{on ? formatDate(on, { month: 'short', day: 'numeric' }) : 'estimate'}</small>);

// Longs the way an exchange's positions tab lists them, and everything else beside
// it. View only. On a phone each row becomes a card (life.css).
export function PositionTables({ positions, ticks, current, onOpen }: { positions: Position[]; ticks: Record<string, Tick>; current: string; onOpen: (key: string) => void }) {
  const longs = positions.filter((p) => p.kind === 'long');
  const rest = positions.filter((p) => p.kind !== 'long');
  const [tab, setTab] = useState<'positions' | 'holdings'>(longs.length ? 'positions' : 'holdings');
  if (!positions.length) return null;

  return (
    <div className="life-ch-pos">
      <div className="life-ch-set" role="group" aria-label="Show">
        <button type="button" aria-pressed={tab === 'positions'} onClick={() => setTab('positions')}>Positions ({longs.length})</button>
        <button type="button" aria-pressed={tab === 'holdings'} onClick={() => setTab('holdings')}>Holdings ({rest.length})</button>
      </div>
      {tab === 'positions' ? (
        !longs.length ? <p className="life-inv-note">No open futures.</p> : (
          <>
            <div className="life-inv-scroll">
              <table className="life-ch-table">
                <thead><tr><th>Contract</th>{['Qty', 'Value', 'Entry price', 'Mark price', 'Liq. price', 'Breakeven', 'IM', 'MM', 'Stop', 'Unrealized P&L'].map((h) => <th key={h} className="is-num">{h}</th>)}</tr></thead>
                <tbody>
                  {longs.map((p) => {
                    const mark = ticks[`${p.asset.symbol}USDT`]?.mark ?? p.price;
                    const gain = mark === null || p.entry_price === null ? null : (mark - p.entry_price) * p.quantity;
                    return (
                      <tr key={p.id} className={chartName(p) === current ? 'is-current' : undefined}>
                        <td><button type="button" onClick={() => onOpen(chartName(p))}><b>{p.asset.symbol}USDT</b><small><span className="is-up">Long</span> Cross{p.leverage ? ` ${amount(p.leverage)}x` : ''}</small></button></td>
                        <td className="is-num" data-label="Qty">{amount(p.quantity)}</td>
                        <td className="is-num" data-label="Value">{two(mark === null ? null : mark * p.quantity)}</td>
                        <td className="is-num" data-label="Entry price">{money(p.entry_price)}</td>
                        <td className="is-num" data-label="Mark price">{money(mark)}</td>
                        <td className="is-num" data-label="Liq. price">{money(p.wipeout_price)}<Copied on={p.wipeout_checked_on} value={p.wipeout_price} /></td>
                        <td className="is-num" data-label="Breakeven">{money(p.breakeven_price)}{!p.margin_checked_on && <Copied on={null} value={p.breakeven_price} />}</td>
                        <td className="is-num" data-label="IM">{two(p.margin)}<Copied on={p.margin_checked_on} value={p.margin} /></td>
                        <td className="is-num" data-label="MM">{two(p.maintenance_margin)}<Copied on={p.margin_checked_on} value={p.maintenance_margin} /></td>
                        <td className="is-num" data-label="Stop">{money(p.stop_price)}<Copied on={p.stop_checked_on} value={p.stop_price} /></td>
                        <td className="is-num is-gain" data-label="Unrealized P&amp;L"><Gain gain={gain} pct={gain === null || !p.margin ? null : (gain / p.margin) * 100} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="life-inv-note">In USDT. P&amp;L % is of the margin (IM), as exchanges show it. Mark price, value and P&amp;L are live. The rest are copies from your exchange, with their date, or estimates after a trade: send Claude a new screenshot when they change.</p>
          </>
        )
      ) : (
        <div className="life-inv-scroll">
          <table className="life-ch-table">
            <thead><tr><th>Name</th>{['Qty', 'Value', 'Entry price', 'Price', 'Unrealized P&L'].map((h) => <th key={h} className="is-num">{h}</th>)}</tr></thead>
            <tbody>
              {rest.map((p) => (
                <tr key={p.id} className={chartName(p) === current ? 'is-current' : undefined}>
                  <td>{p.kind === 'cash' ? <b>{p.asset.symbol}</b> : <button type="button" onClick={() => onOpen(chartName(p))}><b>{p.asset.symbol}</b></button>}<small>{accountName(p.account)}</small></td>
                  <td className="is-num" data-label="Qty">{amount(p.quantity)}</td>
                  <td className="is-num" data-label="Value">{two(p.value)}</td>
                  <td className="is-num" data-label="Entry price">{money(p.entry_price)}</td>
                  <td className="is-num" data-label="Price">{money(p.price)}</td>
                  <td className="is-num is-gain" data-label="Unrealized P&amp;L"><Gain gain={p.gain} pct={p.gainPct} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
