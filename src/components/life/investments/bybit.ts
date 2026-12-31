import { fromBybit, type Candle, type Timeframe } from '@/lib/life/shared/candles';

// Bybit's public market data, read by the browser. Not through the server,
// which may run in a country Bybit doesn't serve. No key, no account.

const REST = 'https://api.bybit.com/v5/market/kline';
const STREAM = 'wss://stream.bybit.com/v5/public/linear';
export const PAGE = 1000;

export const INTERVAL: Record<Timeframe, string> = { '15m': '15', '1h': '60', '4h': '240', '1D': 'D', '1W': 'W', '1M': 'M' };

/** Up to 1,000 candles, oldest first; before `end` (seconds) when given. */
export async function bybitCandles(symbol: string, tf: Timeframe, end?: number): Promise<Candle[]> {
  const url = `${REST}?category=linear&symbol=${encodeURIComponent(symbol)}&interval=${INTERVAL[tf]}&limit=${PAGE}${end ? `&end=${end * 1000 - 1}` : ''}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
  const json = await res.json();
  if (!res.ok || json.retCode !== 0) throw new Error(`Bybit ${res.status}`);
  return fromBybit(json.result.list);
}

type Message = { topic?: string; data?: unknown };

/** Listens to public topics until the returned function is called. Reconnects by itself; onOpen(true) means it had been cut off. */
export function bybitStream(topics: string[], onMessage: (m: Message) => void, onOpen: (again: boolean) => void): () => void {
  let ws: WebSocket | null = null;
  let done = false;
  let tries = 0;
  let opened = false;
  let heard = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const connect = () => {
    if (done) return;
    const s = new WebSocket(STREAM);
    ws = s;
    s.onopen = () => {
      tries = 0;
      heard = Date.now();
      s.send(JSON.stringify({ op: 'subscribe', args: topics }));
      onOpen(opened);
      opened = true;
    };
    s.onmessage = (e) => {
      heard = Date.now();
      try {
        const m = JSON.parse(String(e.data)) as Message;
        if (m.topic) onMessage(m);
      } catch {
        // Not for us.
      }
    };
    s.onclose = () => {
      if (done || ws !== s) return;
      retry = setTimeout(connect, Math.min(30e3, 1000 * 2 ** tries++));
    };
  };
  connect();

  // Bybit drops a quiet line; and a laptop that slept can hold a dead one that never says it closed.
  const beat = setInterval(() => {
    if (ws?.readyState !== WebSocket.OPEN) return;
    if (Date.now() - heard > 45e3) {
      const old = ws;
      ws = null;
      old.close();
      connect();
    } else ws.send(JSON.stringify({ op: 'ping' }));
  }, 20e3);

  return () => {
    done = true;
    clearTimeout(retry);
    clearInterval(beat);
    ws?.close();
  };
}
