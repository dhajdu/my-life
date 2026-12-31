// Candles for the chart page: one shape for Yahoo and Bybit, and the sums that
// tie a drawn line to a date. Pure, so they can be checked by hand.

export const TIMEFRAMES = ['15m', '1h', '4h', '1D', '1W', '1M'] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];
export const isTimeframe = (v: unknown): v is Timeframe => TIMEFRAMES.includes(v as Timeframe);
export const intraday = (tf: Timeframe) => tf === '15m' || tf === '1h' || tf === '4h';

/** Start of the candle in seconds since 1970, UTC. Daily and longer ones start at midnight of their date. */
export type Candle = { t: number; o: number; h: number; l: number; c: number; v: number };

export const SECONDS: Record<Timeframe, number> = { '15m': 900, '1h': 3600, '4h': 14400, '1D': 86400, '1W': 604800, '1M': 2629800 };
const DAY = 86400;

const merge = (a: Candle, b: Candle): Candle => ({ t: a.t, o: a.o, h: Math.max(a.h, b.h), l: Math.min(a.l, b.l), c: b.c, v: a.v + b.v });

/** Midnight of the day, Monday or first of the month that a local date falls in. */
function periodStart(year: number, month: number, day: number, tf: Timeframe): number {
  if (tf === '1M') return Date.UTC(year, month - 1, 1) / 1000;
  const d = Date.UTC(year, month - 1, day) / 1000;
  // 1 January 1970 was a Thursday.
  return tf === '1W' ? d - (((d / DAY + 3) % 7) * DAY) : d;
}

type YahooChart = {
  meta?: { exchangeTimezoneName?: string };
  timestamp?: number[];
  indicators?: { quote?: Partial<Record<'open' | 'high' | 'low' | 'close' | 'volume', (number | null)[]>>[] };
};

const tidy = (n: number) => Number(n.toPrecision(9));

// Yahoo ends its list with the latest trade as a candle of its own, stamped
// with the time of the trade. It belongs to the candle before it, unless a new
// one has begun. In the weekly and monthly lists it holds the whole of today.
export function fromYahoo(r: YahooChart, tf: Timeframe): Candle[] {
  const q = r.indicators?.quote?.[0];
  if (!r.timestamp || !q) return [];
  const out: Candle[] = [];
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: r.meta?.exchangeTimezoneName || 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' });
  const last = r.timestamp.length - 1;
  r.timestamp.forEach((ts, i) => {
    const [o, h, l, c] = [q.open?.[i], q.high?.[i], q.low?.[i], q.close?.[i]];
    if (!o || !h || !l || !c) return;
    const bar: Candle = { t: ts, o: tidy(o), h: tidy(h), l: tidy(l), c: tidy(c), v: q.volume?.[i] ?? 0 };
    const prev = out[out.length - 1];
    if (intraday(tf)) {
      const start = ts - (ts % 300);
      const gap = prev ? ts - prev.t : Infinity;
      // The closing print of a stock comes exactly one candle after the last one, with no volume.
      if (prev && (start <= prev.t || (i === last && gap < SECONDS[tf]) || (i === last && !bar.v && gap === SECONDS[tf] && r.meta?.exchangeTimezoneName !== 'UTC'))) out[out.length - 1] = merge(prev, bar);
      else out.push({ ...bar, t: start });
    } else {
      const p = Object.fromEntries(parts.formatToParts(ts * 1000).map((x) => [x.type, Number(x.value)]));
      bar.t = periodStart(p.year, p.month, p.day, tf);
      if (prev && prev.t >= bar.t) out[out.length - 1] = merge(prev, bar);
      else out.push(bar);
    }
  });
  return out;
}

/** Bybit's rows, newest first: [start in ms, open, high, low, close, volume, turnover]. */
export function fromBybit(rows: string[][]): Candle[] {
  return rows.map(([t, o, h, l, c, v]) => ({ t: Number(t) / 1000, o: +o, h: +h, l: +l, c: +c, v: +v })).reverse();
}

/** Newer candles over older ones. The first new one may be cut short, so it is left out when there is an older copy. Null if they don't meet. */
export function joinTail(bars: Candle[], tail: Candle[]): Candle[] | null {
  if (!tail.length) return bars;
  if (!bars.length || tail[0].t > bars[bars.length - 1].t) return null;
  const fresh = tail.slice(1);
  if (!fresh.length) return bars;
  return [...bars.filter((b) => b.t < fresh[0].t), ...fresh];
}

// Where a moment falls among the candles, as a position between them: 3.5 is
// halfway from candle 3 to candle 4. Nights and weekends take no room on the
// chart, so past either end it goes on at the average pace.
const pace = (bars: Candle[], tf: Timeframe) => (bars.length > 1 ? (bars[bars.length - 1].t - bars[0].t) / (bars.length - 1) : SECONDS[tf]);

export function positionOf(bars: Candle[], t: number, tf: Timeframe): number {
  const n = bars.length - 1;
  if (n < 0) return 0;
  if (t <= bars[0].t) return (t - bars[0].t) / pace(bars, tf);
  if (t >= bars[n].t) return n + (t - bars[n].t) / pace(bars, tf);
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (bars[m].t <= t) lo = m;
    else hi = m;
  }
  return lo + (t - bars[lo].t) / (bars[hi].t - bars[lo].t);
}

export function timeAt(bars: Candle[], pos: number, tf: Timeframe): number {
  const n = bars.length - 1;
  if (n < 0) return 0;
  if (pos <= 0) return bars[0].t + pos * pace(bars, tf);
  if (pos >= n) return bars[n].t + (pos - n) * pace(bars, tf);
  const k = Math.floor(pos);
  return bars[k].t + (pos - k) * (bars[k + 1].t - bars[k].t);
}

/** The average of the last `n` closes at each candle, from the n-th on. */
export function average(bars: Candle[], n: number): { t: number; value: number }[] {
  const out: { t: number; value: number }[] = [];
  let sum = 0;
  bars.forEach((b, i) => {
    sum += b.c;
    if (i >= n) sum -= bars[i - n].c;
    if (i >= n - 1) out.push({ t: b.t, value: sum / n });
  });
  return out;
}

export type Drawing = { id: string; asset_id: string; kind: 'trend' | 'level'; t1: number | null; p1: number; t2: number | null; p2: number | null };

/** Decimals a price is shown with. */
export const decimals = (price: number) => (price >= 1 ? 2 : price >= 0.01 ? 4 : 6);
export const plain = (v: number, d = decimals(Math.abs(v))) => `${v < 0 ? '−' : ''}${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`;
