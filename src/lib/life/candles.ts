import 'server-only';
import { fromYahoo, type Candle, type Timeframe } from './shared/candles';

// Candles for the chart page from Yahoo Finance's chart endpoint, the one
// prices.ts reads. `tail` asks for the last few only, which an open page does
// every time its prices refresh. Bybit's candles don't pass through here: the
// browser reads them itself (components/life/investments/bybit.ts).

const FULL: Record<Timeframe, [interval: string, span: string]> = {
  '15m': ['15m', 'range=60d'],
  '1h': ['60m', 'range=730d'],
  '4h': ['4h', 'range=730d'],
  // With range=max Yahoo quietly answers in months, so ask by date.
  '1D': ['1d', 'period1=0&period2=9999999999'],
  '1W': ['1wk', 'period1=0&period2=9999999999'],
  '1M': ['1mo', 'period1=0&period2=9999999999'],
};
const TAIL: Record<Timeframe, string> = { '15m': '5d', '1h': '10d', '4h': '1mo', '1D': '1mo', '1W': '3mo', '1M': '6mo' };

export async function yahooCandles(symbol: string, tf: Timeframe, tail: boolean): Promise<Candle[] | null> {
  const [interval, span] = FULL[tf];
  const url = `finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&${tail ? `range=${TAIL[tf]}` : span}`;
  // Yahoo now and then turns a request away; its second host usually answers.
  for (const host of ['query1', 'query2']) {
    try {
      const res = await fetch(`https://${host}.${url}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(7000), cache: 'no-store' });
      if (!res.ok) continue;
      const bars = fromYahoo((await res.json())?.chart?.result?.[0] ?? {}, tf);
      if (bars.length) return bars;
    } catch {
      // Try the other host.
    }
  }
  return null;
}
