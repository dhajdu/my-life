// The sums behind the Investments page. Pure, so they can be checked by hand
// and reused by the iPhone app.

export type AssetKind = 'stock' | 'crypto' | 'cash';
export type HoldingKind = 'stock' | 'coin' | 'cash' | 'long';
/** Where something is held: any broker, exchange or wallet, in the owner's own words. */
export type Account = string;

export type Asset = {
  id: string;
  symbol: string;
  name: string;
  kind: AssetKind;
  yahoo_symbol: string | null;
  coingecko_id: string | null;
  currency: string;
  watch_list: 'watch' | 'security' | null;
  sort_order: number;
};

export type Price = {
  price: number;
  change_pct: number | null;
  price_at: string;
  session_start: string | null;
  session_end: string | null;
  fetched_at: string;
  history: [string, number][];
  ath: number | null;
};

export type Holding = {
  id: string;
  slug: string;
  account: Account;
  kind: HoldingKind;
  quantity: number;
  entry_price: number | null;
  cost: number | null;
  breakeven_price: number | null;
  leverage: number | null;
  margin: number | null;
  wipeout_price: number | null;
  wipeout_checked_on: string | null;
  caution_below: number | null;
  danger_below: number | null;
  maintenance_margin: number | null;
  margin_checked_on: string | null;
  stop_price: number | null;
  stop_checked_on: string | null;
  asset: Asset;
};

export type Position = Holding & {
  price: number | null;
  /** What it adds to the bars: its worth now, or for a long the money set aside. */
  value: number | null;
  gain: number | null;
  gainPct: number | null;
};

export function position(h: Holding, price: number | null): Position {
  const p = h.asset.kind === 'cash' ? 1 : price;
  if (h.kind === 'long') {
    // Price only: the exchange's 8-hour funding fees are not in here.
    const gain = p === null || h.entry_price === null ? null : (p - h.entry_price) * h.quantity;
    const bet = (h.entry_price ?? 0) * h.quantity;
    return { ...h, price: p, value: h.margin, gain, gainPct: gain === null || !bet ? null : (gain / bet) * 100 };
  }
  const value = p === null ? null : p * h.quantity;
  const gain = h.kind === 'cash' || value === null || h.cost === null ? null : value - h.cost;
  return { ...h, price: p, value, gain, gainPct: gain === null || !h.cost ? null : (gain / h.cost) * 100 };
}

const add = (xs: (number | null)[]) => xs.reduce<number | null>((a, x) => (a === null || x === null ? null : a + x), 0);

/** An account's name for the page: one saved in lower case gets its capital. */
export const accountName = (a: Account) => (a === a.toLowerCase() ? a.charAt(0).toUpperCase() + a.slice(1) : a);

export type AccountTotal = { account: Account; name: string; positions: Position[]; hasLong: boolean; hasCrypto: boolean; value: number | null };

// What a position adds to a total. A long's margin is already inside its
// account's cash balance, so a long adds only its gain or loss.
const adds = (p: Position) => (p.kind === 'long' ? p.gain : p.value);

/** The accounts in the order the page lists them: stocks only, then crypto, then those with a long, each by name. */
export function byAccount(ps: Position[]): AccountTotal[] {
  return [...new Set(ps.map((p) => p.account))]
    .map((account) => {
      const positions = ps.filter((p) => p.account === account);
      const hasLong = positions.some((p) => p.kind === 'long');
      return { account, name: accountName(account), positions, hasLong, hasCrypto: hasLong || positions.some((p) => p.kind === 'coin'), value: add(positions.map(adds)) };
    })
    .sort((a, b) => Number(a.hasLong) - Number(b.hasLong) || Number(a.hasCrypto) - Number(b.hasCrypto) || a.name.localeCompare(b.name));
}

export type Totals = {
  /** Null when a price is missing, or when nothing of the kind is held (see `has`). */
  stocks: number | null;
  stocksCost: number | null;
  /** Coins, longs, and the cash that sits beside them. */
  crypto: number | null;
  cryptoBy: { name: string; value: number | null }[];
  /** Cash in accounts with no crypto. */
  cash: number | null;
  total: number | null;
  has: { stocks: boolean; crypto: boolean; cash: boolean };
};

// A missing price makes every total that needs it null: a total that quietly
// leaves something out is worse than none.
export function totals(ps: Position[]): Totals {
  const stock = ps.filter((p) => p.kind === 'stock');
  const accounts = byAccount(ps);
  const cryptoBy = accounts.filter((a) => a.hasCrypto).map((a) => ({ name: a.name, value: add(a.positions.filter((p) => p.kind !== 'stock').map(adds)) }));
  const idle = accounts.filter((a) => !a.hasCrypto).flatMap((a) => a.positions.filter((p) => p.kind === 'cash'));
  return {
    stocks: add(stock.map(adds)),
    stocksCost: add(stock.map((p) => p.cost)),
    crypto: add(cryptoBy.map((c) => c.value)),
    cryptoBy,
    cash: add(idle.map(adds)),
    total: add(ps.map(adds)),
    has: { stocks: stock.length > 0, crypto: cryptoBy.length > 0, cash: idle.length > 0 },
  };
}

export type Danger = 'clear' | 'caution' | 'danger';
export const DANGER_WORD: Record<Danger, string> = { clear: 'Clear', caution: 'Caution', danger: 'Danger' };

// Above the caution line is clear; from there down to the danger line, both
// lines included, is caution; under the danger line is danger.
export function danger(price: number, cautionBelow: number, dangerBelow: number): Danger {
  if (price < dangerBelow) return 'danger';
  return price > cautionBelow ? 'clear' : 'caution';
}

/** Crypto trades all day, so an older price than this means the source is failing. */
export const STALE_MS = 30 * 60e3;

/** How far the price can fall before the bet is wiped out, in %. Never below 0. */
export function dropToWipeout(price: number, wipeout: number): number {
  return Math.max(0, ((price - wipeout) / price) * 100);
}

// Whether to send an alert, and which status to remember. Only getting worse
// sends one. Getting better is remembered once the price is 3% past the line,
// so a price that hovers on a line sends one alert, not one every 5 minutes.
const RANK: Record<Danger, number> = { clear: 0, caution: 1, danger: 2 };
export function alertStep(last: Danger | null, price: number, cautionBelow: number, dangerBelow: number): { status: Danger; send: boolean } {
  const now = danger(price, cautionBelow, dangerBelow);
  const was = last ?? 'clear';
  if (RANK[now] > RANK[was]) return { status: now, send: true };
  const settled = danger(price, cautionBelow * 1.03, dangerBelow * 1.03);
  return { status: RANK[settled] < RANK[was] ? settled : was, send: false };
}

export type Trend = { points: number[]; pct: number; since: string; short: boolean };

// The last 90 days of closes with today's price as the last point. `short`
// marks a name too new to have 90 days.
export function trend(history: [string, number][], price: number, today: string): Trend | null {
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - 90 * 864e5).toISOString().slice(0, 10);
  const days = history.filter(([d]) => d >= from && d < today);
  if (!days.length) return null;
  const points = [...days.map(([, c]) => c), price];
  const late = (Date.parse(`${days[0][0]}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 864e5;
  return { points, pct: ((price - points[0]) / points[0]) * 100, since: days[0][0], short: late > 7 };
}

// A coin can trade at a freak price for its first few hours, and measured from
// there every later price looks like a collapse. List one here to leave its
// spike out: ABC: { spike: 3000, high: 1200, name: 'high since 2017' }.
const LAUNCH: Record<string, { spike: number; high: number; name: string } | undefined> = {
};

/** The high of a name whose launch spike is left out, or null for every other name. */
export function highSinceLaunch(symbol: string, listed: number | null | undefined, kept: number | null | undefined, seen: number[]): number | null {
  const l = LAUNCH[symbol];
  if (!l) return null;
  const isSpike = (v: number) => Math.abs(v / l.spike - 1) < 0.001;
  // Past the spike, the listed all-time high is the real one again.
  const past = [listed].filter((v): v is number => !!v && v > l.spike && !isSpike(v));
  return Math.max(l.high, ...past, ...seen, ...(kept && !isSpike(kept) ? [kept] : []));
}
export function highName(symbol: string, high: number | null): string {
  const l = LAUNCH[symbol];
  return l && high !== null && high < l.spike * 0.999 ? l.name : 'ATH';
}

export function belowAth(price: number, ath: number | null): number | null {
  return ath === null ? null : Math.max(0, ((ath - price) / ath) * 100);
}

/** Open while the trading session runs. A holiday has a session but no trades, so the price stays old. */
export function marketOpen(p: Pick<Price, 'price_at' | 'session_start' | 'session_end'>, now: number): boolean {
  if (!p.session_start || !p.session_end) return true;
  return now >= Date.parse(p.session_start) && now < Date.parse(p.session_end) && Date.parse(p.price_at) >= Date.parse(p.session_start);
}

export const isUp = (v: number) => v >= 0;

export function money(v: number, currency = 'USD', digits?: number): string {
  const d = digits ?? (Math.abs(v) >= 1000 && currency !== 'USD' ? 0 : Math.abs(v) < 1 ? 4 : 2);
  const n = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return `${v < 0 ? '−' : ''}${currency === 'USD' ? '$' : `${currency} `}${n}`;
}
export function signedMoney(v: number): string {
  return `${v >= 0 ? '+' : ''}${money(v, 'USD', 2)}`;
}
export function signedPct(v: number): string {
  return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}%`;
}
export function amount(v: number): string {
  return v.toLocaleString('en-US', { maximumFractionDigits: 8 });
}

// In the time zone given, or without one the browser's own.
export function localTime(iso: string, withDay = true, timeZone?: string): string {
  return new Date(iso).toLocaleString('en-US', { timeZone, timeZoneName: 'short', ...(withDay ? { weekday: 'short', day: 'numeric', month: 'short' } : {}), hour: 'numeric', minute: '2-digit' });
}

/** Which chart a holding opens (/life/investments/chart?name=): a long has its own, a coin or stock goes by its symbol. */
export const chartName = (p: Pick<Holding, 'kind' | 'slug' | 'asset'>) => (p.kind === 'long' ? p.slug : p.asset.symbol);
export const chartHref = (name: string) => `/life/investments/chart?name=${encodeURIComponent(name)}`;
