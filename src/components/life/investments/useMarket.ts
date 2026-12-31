'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { joinTail, type Candle, type Timeframe } from '@/lib/life/shared/candles';
import { INTERVAL, PAGE, bybitCandles, bybitStream } from './bybit';

export type Feed = { key: string; bars: Candle[]; source: 'bybit' | 'yahoo'; at: number; error: boolean };

// The last good candles of each chart, so switching back is instant and a chart
// still opens when its source is down. Market data only, in this browser.
const memory = new Map<string, Feed>();
const STORE = 'life-candles:';
const KEEP_BARS = 400;
const KEEP_CHARTS = 40;

function remember(f: Feed) {
  memory.set(f.key, f);
  try {
    const rows = f.bars.slice(-KEEP_BARS).map((b) => [b.t, b.o, b.h, b.l, b.c, b.v]);
    localStorage.setItem(STORE + f.key, JSON.stringify({ at: f.at, source: f.source, rows }));
    const mine = Object.keys(localStorage).filter((k) => k.startsWith(STORE));
    if (mine.length > KEEP_CHARTS) {
      const age = (k: string) => (JSON.parse(localStorage.getItem(k) ?? '{}') as { at?: number }).at ?? 0;
      mine.sort((a, b) => age(a) - age(b)).slice(0, mine.length - KEEP_CHARTS).forEach((k) => localStorage.removeItem(k));
    }
  } catch {
    // Storage is full or off: the chart works without it.
  }
}

const toCandles = (rows: number[][]): Candle[] => rows.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }));

function recall(key: string): Feed | null {
  const m = memory.get(key);
  if (m) return m;
  try {
    const s = JSON.parse(localStorage.getItem(STORE + key) ?? 'null');
    return s ? { key, bars: toCandles(s.rows), source: s.source, at: s.at, error: false } : null;
  } catch {
    return null;
  }
}

async function yahoo(assetId: string, tf: Timeframe, tail: boolean): Promise<Candle[]> {
  const res = await fetch(`/api/life/candles?asset=${assetId}&tf=${tf}${tail ? '&tail=1' : ''}`, { signal: AbortSignal.timeout(20e3) });
  if (!res.ok) throw new Error(`candles ${res.status}`);
  return toCandles((await res.json()).bars);
}

// The candles of one chart. Futures come from Bybit and move live; if Bybit
// can't be reached they fall back to Yahoo's price of the coin. Yahoo's are
// topped up each time the page refreshes its prices (`tick` changes).
export function useCandles(assetId: string, bybit: string | null, tf: Timeframe, tick: number): { feed: Feed | null; failed: boolean; older: () => void } {
  const key = `${bybit ?? assetId}:${tf}`;
  const [state, setState] = useState<Feed | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const saved = useMemo(() => recall(key), [key]);
  const feed = state?.key === key ? state : saved;

  const latest = useRef<Feed | null>(null);
  const reload = useRef<(() => void) | null>(null);
  const paging = useRef(false);
  const atStart = useRef(new Set<string>());

  useEffect(() => {
    let live = true;
    let stop: (() => void) | undefined;
    let busy = false;
    latest.current = null;

    const put = (bars: Candle[], source: Feed['source'], save = true) => {
      if (!live || !bars.length) return;
      const f: Feed = { key, bars, source, at: Date.now(), error: false };
      latest.current = f;
      if (save) remember(f);
      else memory.set(key, f);
      setState(f);
    };
    const trouble = () => {
      if (!live) return;
      const f = latest.current ?? recall(key);
      if (f) setState({ ...f, error: true });
      else setFailedKey(key);
    };

    const fromYahoo = async () => {
      const now = latest.current;
      if (now?.source === 'yahoo') {
        const joined = joinTail(now.bars, await yahoo(assetId, tf, true));
        if (joined) return put(joined, 'yahoo');
      }
      put(await yahoo(assetId, tf, false), 'yahoo');
    };

    const fromBybit = async () => {
      const page = await bybitCandles(bybit!, tf);
      if (page.length < PAGE) atStart.current.add(key);
      const now = latest.current;
      // After a break, keep the older pages already loaded.
      const kept = now?.source === 'bybit' && page.length && now.bars[now.bars.length - 1].t >= page[0].t ? now.bars.filter((b) => b.t < page[0].t) : [];
      put([...kept, ...page], 'bybit');
    };

    const load = async () => {
      if (busy) return;
      busy = true;
      try {
        if (bybit) {
          try {
            await fromBybit();
            if (live && !stop) listen();
            return;
          } catch {
            // Bybit's own candles, even a little old, beat another market's.
            if (latest.current?.source === 'bybit') return trouble();
          }
        }
        await fromYahoo();
      } catch {
        trouble();
      } finally {
        busy = false;
      }
    };

    const listen = () => {
      stop = bybitStream(
        [`kline.${INTERVAL[tf]}.${bybit}`],
        (m) => {
          const now = latest.current;
          const k = (m.data as { start: number; open: string; high: string; low: string; close: string; volume: string }[] | undefined)?.at(-1);
          if (!k || now?.source !== 'bybit') return;
          const bar: Candle = { t: k.start / 1000, o: +k.open, h: +k.high, l: +k.low, c: +k.close, v: +k.volume };
          const end = now.bars[now.bars.length - 1];
          if (bar.t < end.t) return;
          put([...(bar.t === end.t ? now.bars.slice(0, -1) : now.bars), bar], 'bybit', false);
        },
        (again) => {
          if (again) void load();
        },
      );
    };

    reload.current = () => {
      // The stream keeps Bybit's candles current; ask again only if it has gone quiet.
      const now = latest.current;
      if (now?.source === 'bybit' && Date.now() - now.at < 60e3) return;
      void load();
    };
    void load();
    return () => {
      live = false;
      stop?.();
      reload.current = null;
    };
  }, [key, assetId, bybit, tf]);

  // The first run is the load above, still busy, so this asks only from the next tick on.
  useEffect(() => {
    reload.current?.();
  }, [tick]);

  // Bybit gives 1,000 candles at a time: fetch the page before when the chart is dragged back to its start.
  const older = useCallback(() => {
    const now = latest.current;
    if (!bybit || paging.current || now?.source !== 'bybit' || atStart.current.has(now.key) || now.bars.length > 12 * PAGE) return;
    paging.current = true;
    bybitCandles(bybit, tf, now.bars[0].t)
      .then((page) => {
        if (page.length < PAGE) atStart.current.add(now.key);
        const cur = latest.current;
        if (!page.length || cur?.key !== now.key) return;
        const f = { ...cur, bars: [...page.filter((b) => b.t < cur.bars[0].t), ...cur.bars] };
        latest.current = f;
        memory.set(f.key, f);
        setState(f);
      })
      .catch(() => {})
      .finally(() => {
        paging.current = false;
      });
  }, [bybit, tf]);

  return { feed, failed: !feed && failedKey === key, older };
}

export type Tick = { mark: number | null; last: number | null; changePct: number | null };

/** Bybit's live mark price, last price and 24-hour change for each symbol. */
export function useTickers(symbols: string): Record<string, Tick> {
  const [ticks, setTicks] = useState<Record<string, Tick>>({});
  useEffect(() => {
    if (!symbols) return;
    const now: Record<string, Tick> = {};
    let dirty = false;
    const stop = bybitStream(
      symbols.split(',').map((s) => `tickers.${s}`),
      (m) => {
        // After the first message only what changed is sent.
        const d = m.data as { symbol: string; markPrice?: string; lastPrice?: string; price24hPcnt?: string } | undefined;
        if (!d?.symbol) return;
        const was = now[d.symbol] ?? { mark: null, last: null, changePct: null };
        now[d.symbol] = {
          mark: d.markPrice ? +d.markPrice : was.mark,
          last: d.lastPrice ? +d.lastPrice : was.last,
          changePct: d.price24hPcnt ? +d.price24hPcnt * 100 : was.changePct,
        };
        dirty = true;
      },
      () => {},
    );
    // Several messages a second: once a second is enough to read.
    let quiet = 0;
    const id = setInterval(() => {
      if (dirty) {
        dirty = false;
        quiet = 0;
        setTicks({ ...now });
      } else if (++quiet === 60) {
        // Cut off: fall back to the page's own prices instead of showing old ones as live.
        for (const k of Object.keys(now)) delete now[k];
        setTicks({});
      }
    }, 1000);
    return () => {
      stop();
      clearInterval(id);
    };
  }, [symbols]);
  return ticks;
}
