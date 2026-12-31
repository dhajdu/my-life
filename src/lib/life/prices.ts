import 'server-only';
import { getOwnerId, lifeAdmin } from './supabase-admin';
import { highSinceLaunch, type Asset } from './shared/investments-math';

// Market prices for the Investments page and the strip on Today. Live prices
// come from Yahoo Finance in two requests, whatever the number of names, so an
// open page can ask every 30 seconds. CoinGecko's free service allows about
// five requests a minute, shared with strangers: it gives crypto's all-time
// highs once a day, and prices only when Yahoo has none. Both can fail, so the
// last good price of each asset stays in asset_prices and says how old it is.
//
// Uses the secret key because pages may only read asset_prices. It handles
// market data only, never holdings, and callers check for the owner first.

// A little under the open page's 30 seconds (AutoRefresh.tsx), so each of its visits finds new prices.
const FRESH_MS = 25e3;
const HISTORY_MS = 6 * 3600e3;
const ATH_MS = 24 * 3600e3;

type Row = {
  asset_id: string;
  owner_id: string;
  price: number;
  change_pct: number | null;
  price_at: string;
  source: 'yahoo' | 'coingecko';
  session_start: string | null;
  session_end: string | null;
  fetched_at: string;
  history: [string, number][];
  history_at: string | null;
  ath: number | null;
  ath_at: string | null;
};

type Chart = { bars: [string, number][]; high: number | null };

const iso = (s: number) => new Date(s * 1000).toISOString();

async function yahoo(symbol: string, range: '3mo' | 'max', interval: '1d' | '1mo'): Promise<Chart | null> {
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const r = (await res.json())?.chart?.result?.[0];
    if (!r?.timestamp) return null;
    const q = r.indicators?.quote?.[0] ?? {};
    const offset = Number(r.meta?.gmtoffset) || 0;
    const bars: [string, number][] = [];
    (r.timestamp as number[]).forEach((t, i) => {
      const c = q.close?.[i];
      if (typeof c === 'number' && c > 0) bars.push([iso(t + offset).slice(0, 10), c]);
    });
    const highs = ((q.high ?? []) as unknown[]).filter((h): h is number => typeof h === 'number' && h > 0);
    return { bars, high: highs.length ? Math.max(...highs) : null };
  } catch {
    return null;
  }
}

type Live = Pick<Row, 'price' | 'change_pct' | 'price_at' | 'source' | 'session_start' | 'session_end'> & { dayHigh: number | null };

const DAY_S = 24 * 3600;

// Every live price in one request. Undocumented, like the chart endpoint.
async function yahooLive(symbols: string[], kind: Asset['kind']): Promise<Map<string, Live>> {
  const out = new Map<string, Live>();
  if (!symbols.length) return out;
  try {
    const res = await fetch(`https://query1.finance.yahoo.com/v7/finance/spark?symbols=${symbols.map(encodeURIComponent).join(',')}&range=${kind === 'crypto' ? '2d' : '1d'}&interval=5m`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    });
    if (!res.ok) return out;
    for (const { symbol, response } of ((await res.json())?.spark?.result ?? []) as { symbol: string; response?: { meta?: Record<string, unknown>; timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] }[]) {
      const r = response?.[0];
      const m = r?.meta;
      const price = Number(m?.regularMarketPrice);
      const at = Number(m?.regularMarketTime);
      if (!m || !(price > 0) || !(at > 0)) continue;
      // Stocks: against the previous close. Crypto never closes: against the price 24 hours earlier.
      let base = Number(m.previousClose ?? m.chartPreviousClose);
      if (kind === 'crypto') {
        const close = r.indicators?.quote?.[0]?.close ?? [];
        const i = (r.timestamp ?? []).findLastIndex((t, n) => t <= at - DAY_S && (close[n] ?? 0) > 0);
        base = i < 0 ? 0 : close[i]!;
      }
      const session = (m.currentTradingPeriod as { regular?: { start?: number; end?: number } } | undefined)?.regular;
      out.set(symbol, {
        price,
        change_pct: base > 0 ? ((price - base) / base) * 100 : null,
        price_at: iso(at),
        source: 'yahoo',
        session_start: kind === 'stock' && session?.start ? iso(session.start) : null,
        session_end: kind === 'stock' && session?.end ? iso(session.end) : null,
        dayHigh: Number(m.regularMarketDayHigh) > 0 ? Number(m.regularMarketDayHigh) : null,
      });
    }
  } catch {
    // CoinGecko fills in for crypto; stocks keep their last good price.
  }
  return out;
}

type Coin = { price: number; changePct: number | null; at: string; ath: number | null };

async function coingecko(ids: string[]): Promise<Map<string, Coin>> {
  const out = new Map<string, Coin>();
  if (!ids.length) return out;
  try {
    const key = process.env.COINGECKO_API_KEY;
    const res = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids.map(encodeURIComponent).join(',')}`, {
      headers: { Accept: 'application/json', ...(key ? { 'x-cg-demo-api-key': key } : {}) },
      signal: AbortSignal.timeout(6000),
      cache: 'no-store',
    });
    if (!res.ok) return out;
    for (const c of (await res.json()) as { id: string; current_price: number | null; price_change_percentage_24h: number | null; last_updated: string; ath: number | null }[]) {
      if (c.current_price && c.current_price > 0) out.set(c.id, { price: c.current_price, changePct: c.price_change_percentage_24h, at: c.last_updated, ath: c.ath });
    }
  } catch {
    // Yahoo's price, or the last good one, stands.
  }
  return out;
}

const older = (at: string | null | undefined, ms: number, now: number) => !at || now - Date.parse(at) >= ms;

async function refreshOne(a: Asset, was: Row | undefined, quote: Live | undefined, coin: Coin | undefined, owner: string, now: number): Promise<Row | null> {
  const [daily, all] = await Promise.all([
    older(was?.history_at, HISTORY_MS, now) ? yahoo(a.yahoo_symbol!, '3mo', '1d') : null,
    a.kind === 'stock' && older(was?.ath_at, ATH_MS, now) ? yahoo(a.yahoo_symbol!, 'max', '1mo') : null,
  ]);

  const { dayHigh = null, ...yahooPrice } = quote ?? {};
  let live = quote
    ? (yahooPrice as Omit<Live, 'dayHigh'>)
    : coin
      ? { price: coin.price, change_pct: coin.changePct, price_at: coin.at, source: 'coingecko' as const, session_start: null, session_end: null }
      : null;
  if (!live) return null;
  // Never step back to an older price than the one already kept.
  if (was && Date.parse(live.price_at) < Date.parse(was.price_at)) {
    live = { price: was.price, change_pct: was.change_pct, price_at: was.price_at, source: was.source, session_start: live.session_start ?? was.session_start, session_end: live.session_end ?? was.session_end };
  }

  const highs = [was?.ath, all?.high, dayHigh, coin?.ath, live.price].filter((x): x is number => typeof x === 'number' && x > 0);
  // Until the full history has been read once, there is no high to compare with.
  const known = a.kind === 'stock' ? !!(all?.high || was?.ath) : !!(coin?.ath || was?.ath);
  // A split rescales a stock's past, so a fresh full history replaces the kept high.
  const ath = highSinceLaunch(a.symbol, coin?.ath, was?.ath, dayHigh === null ? [live.price] : [dayHigh, live.price]) ?? (!known ? null : all?.high ? Math.max(all.high, dayHigh ?? 0, live.price) : coin?.ath ? Math.max(coin.ath, live.price) : Math.max(...highs));
  return {
    asset_id: a.id,
    owner_id: owner,
    ...live,
    fetched_at: new Date(now).toISOString(),
    history: daily?.bars.length ? daily.bars : was?.history ?? [],
    history_at: daily?.bars.length ? new Date(now).toISOString() : was?.history_at ?? null,
    ath,
    ath_at: all?.high || coin?.ath ? new Date(now).toISOString() : was?.ath_at ?? null,
  };
}

/** Brings every price that has gone stale up to date. Returns the symbols that could not be. */
export async function refreshPrices(): Promise<{ checked: number; failed: string[] }> {
  const owner = await getOwnerId();
  const [assetsRes, pricesRes] = await Promise.all([
    lifeAdmin.from('market_assets').select('*').eq('owner_id', owner).neq('kind', 'cash'),
    lifeAdmin.from('asset_prices').select('*').eq('owner_id', owner),
  ]);
  if (assetsRes.error) throw new Error(assetsRes.error.message);
  if (pricesRes.error) throw new Error(pricesRes.error.message);
  const now = Date.now();
  const kept = new Map((pricesRes.data as Row[]).map((r) => [r.asset_id, { ...r, price: Number(r.price), ath: r.ath === null ? null : Number(r.ath) }]));
  const stale = (assetsRes.data as Asset[]).filter((a) => older(kept.get(a.id)?.fetched_at, FRESH_MS, now));
  if (!stale.length) return { checked: 0, failed: [] };

  const symbols = (kind: Asset['kind']) => stale.flatMap((a) => (a.kind === kind && a.yahoo_symbol ? [a.yahoo_symbol] : []));
  const [stocks, crypto] = await Promise.all([yahooLive(symbols('stock'), 'stock'), yahooLive(symbols('crypto'), 'crypto')]);
  const quoteOf = (a: Asset) => (a.kind === 'stock' ? stocks : crypto).get(a.yahoo_symbol!);
  const coins = await coingecko(
    stale.flatMap((a) => (a.kind === 'crypto' && a.coingecko_id && (!quoteOf(a) || older(kept.get(a.id)?.ath_at, ATH_MS, now)) ? [a.coingecko_id] : [])),
  );
  const rows = await Promise.all(stale.map((a) => refreshOne(a, kept.get(a.id), quoteOf(a), a.coingecko_id ? coins.get(a.coingecko_id) : undefined, owner, now)));
  const good = rows.filter((r): r is Row => r !== null);
  if (good.length) {
    const { error } = await lifeAdmin.from('asset_prices').upsert(good);
    if (error) throw new Error(error.message);
  }
  return { checked: stale.length, failed: stale.filter((_, i) => !rows[i]).map((a) => a.symbol) };
}
