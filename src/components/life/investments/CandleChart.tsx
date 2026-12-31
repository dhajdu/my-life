'use client';

import { useEffect, useRef } from 'react';
import {
  CandlestickSeries, ColorType, CrosshairMode, HistogramSeries, LineSeries, LineStyle, TickMarkType, createChart,
  type IChartApi, type IPriceLine, type ISeriesApi, type Time, type UTCTimestamp,
} from 'lightweight-charts';
import { average, decimals, intraday, plain, type Candle, type Drawing, type Timeframe } from '@/lib/life/shared/candles';
import { DrawnLines, type Point } from './drawnLines';

export type Level = { label: 'Entry' | 'Stop' | 'Liq.'; price: number; /** Worked out here, not copied from Bybit. */ estimate?: boolean };
export type Tool = 'trend' | 'level' | null;
export const LEVEL_COLOR: Record<Level['label'], string> = { Entry: '#1757B8', Stop: '#8A5A00', 'Liq.': '#B3261E' };

const UP = '#157A5A';
const DOWN = '#B3261E';
export const AVERAGE_OF = 20;
/** A chart opens on this many of the latest candles. */
const OPENS_ON = 12;
/** A level stretches the chart to stay in view only if it is within this share of the candles' range. */
const STRETCH = 0.3;

// The library shows times as if they were UTC, so candles within a day are
// moved to the browser's time zone: today's offset for all of them, so none
// overlap when the clocks change. Daily ones and longer are dates and stay put.
const OFFSET = -new Date().getTimezoneOffset() * 60;
const shown = (t: number, tf: Timeframe) => (intraday(tf) ? t + OFFSET : t) as UTCTimestamp;

const date = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t * 1000).toLocaleString('en-US', { timeZone: 'UTC', ...o });
export function candleTime(t: number, tf: Timeframe): string {
  const s = shown(t, tf);
  if (tf === '1M') return date(s, { month: 'short', year: 'numeric' });
  return date(s, intraday(tf) ? { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric', year: 'numeric' });
}

const candle = (b: Candle, tf: Timeframe) => ({ time: shown(b.t, tf), open: b.o, high: b.h, low: b.l, close: b.c });
const volume = (b: Candle, tf: Timeframe) => ({ time: shown(b.t, tf), value: b.v });

type Props = {
  /** Changes when another name or timeframe is shown; the view then starts afresh. */
  view: string;
  bars: Candle[];
  tf: Timeframe;
  levels: Level[];
  drawings: Drawing[];
  picked: string | null;
  tool: Tool;
  showAverage: boolean;
  label: string;
  onDraw: (kind: 'trend' | 'level', a: Point, b: Point | null) => void;
  onStart: (started: boolean) => void;
  onPick: (id: string | null) => void;
  onHover: (bar: Candle | null) => void;
  onFar: (far: Level[]) => void;
  onEdge: () => void;
};

export function CandleChart(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef(props);
  const parts = useRef<{ chart: IChartApi; candles: ISeriesApi<'Candlestick'>; volumes: ISeriesApi<'Histogram'>; avg: ISeriesApi<'Line'>; lines: DrawnLines; prices: IPriceLine[] } | null>(null);
  const drawn = useRef<{ view: string; bars: Candle[] }>({ view: '', bars: [] });
  const start = useRef<Point | null>(null);

  useEffect(() => {
    now.current = props;
  });

  // Which levels are out of sight, so the page can name them above the chart.
  const checkFar = useRef(() => {
    const p = parts.current;
    const { bars, levels, onFar } = now.current;
    const r = p?.chart.timeScale().getVisibleLogicalRange();
    if (!p || !r || !bars.length) return;
    const seen = bars.slice(Math.max(0, Math.floor(r.from)), Math.max(1, Math.ceil(r.to) + 1));
    if (!seen.length) return;
    const [lo, hi] = reach(seen, levels);
    onFar(levels.filter((l) => l.price < lo || l.price > hi));
  });

  useEffect(() => {
    const el = box.current!;
    const chart = createChart(el, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: '#FFFFFF' }, textColor: '#5C6178', fontFamily: getComputedStyle(el).fontFamily, fontSize: 11, attributionLogo: true },
      grid: { vertLines: { visible: false }, horzLines: { color: '#F0F1F3' } },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: { borderVisible: false, entireTextOnly: true },
      timeScale: {
        borderVisible: false, timeVisible: true, secondsVisible: false,
        // Full screen or hiding the list makes the same candles bigger, not more of them.
        lockVisibleTimeRangeOnResize: true,
        tickMarkFormatter: (t: Time, type: TickMarkType) =>
          date(t as number, type === TickMarkType.Year ? { year: 'numeric' } : type === TickMarkType.Month ? { month: 'short' } : type === TickMarkType.DayOfMonth ? { day: 'numeric', month: 'short' } : { hour: 'numeric', minute: '2-digit' }),
      },
      localization: { priceFormatter: (v: number) => plain(v), timeFormatter: (t: Time) => candleTime((t as number) - (intraday(now.current.tf) ? OFFSET : 0), now.current.tf) },
      // A page must still scroll when a finger starts on the chart.
      handleScroll: { vertTouchDrag: false },
      // The library's own reset goes to its narrow candles; see reset below.
      handleScale: { axisDoubleClickReset: { time: false, price: true } },
    });
    const volumes = chart.addSeries(HistogramSeries, { color: '#DDE3EE', priceScaleId: '', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
    volumes.priceScale().applyOptions({ scaleMargins: { top: 0.88, bottom: 0 } });
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: UP, downColor: DOWN, wickUpColor: UP, wickDownColor: DOWN, borderVisible: false, priceLineStyle: LineStyle.Dotted,
      autoscaleInfoProvider: (original: () => { priceRange: { minValue: number; maxValue: number } | null } | null) => {
        const info = original();
        if (!info?.priceRange) return info;
        const [minValue, maxValue] = stretch(info.priceRange.minValue, info.priceRange.maxValue, now.current.levels);
        return { ...info, priceRange: { minValue, maxValue } };
      },
    });
    candles.priceScale().applyOptions({ scaleMargins: { top: 0.06, bottom: 0.16 } });
    const avg = chart.addSeries(LineSeries, { color: '#C98A12', lineWidth: 2, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false });
    const lines = new DrawnLines();
    candles.attachPrimitive(lines);
    parts.current = { chart, candles, volumes, avg, lines, prices: [] };
    drawn.current = { view: '', bars: [] };

    chart.subscribeCrosshairMove((e) => {
      const { bars, onHover } = now.current;
      onHover(e.point && e.logical !== undefined ? bars[e.logical] ?? null : null);
      if (start.current && e.point) {
        const b = lines.point(e.point.x, e.point.y);
        if (b) lines.set({ draft: { a: start.current, b } });
      }
    });
    // The page's own clicks and taps: the library drops a second click that
    // follows quickly on the first, which is how a short trend line gets drawn.
    let down: { x: number; y: number; at: number } | null = null;
    const press = (e: PointerEvent) => {
      down = e.isPrimary && e.button === 0 ? { x: e.clientX, y: e.clientY, at: e.timeStamp } : null;
    };
    const click = (e: PointerEvent) => {
      const from = down;
      down = null;
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) > 6 || e.timeStamp - from.at > 700 || (e.target as Element).closest('a')) return;
      const r = el.getBoundingClientRect();
      const [x, y] = [e.clientX - r.left, e.clientY - r.top];
      if (x > chart.timeScale().width() || y > r.height - chart.timeScale().height()) return;
      const { tool, onDraw, onStart, onPick } = now.current;
      if (!tool) return onPick(lines.near(x, y));
      const at = lines.point(x, y);
      if (!at) return;
      if (tool === 'level') return onDraw('level', at, null);
      if (!start.current) {
        start.current = at;
        lines.set({ draft: { a: at, b: at } });
        return onStart(true);
      }
      const a = start.current;
      if (a.t === at.t) return;
      start.current = null;
      lines.set({ draft: null });
      onDraw('trend', a, at);
    };
    el.addEventListener('pointerdown', press, true);
    el.addEventListener('pointerup', click, true);
    const reset = (e: MouseEvent) => {
      if (e.clientY > el.getBoundingClientRect().bottom - chart.timeScale().height()) open(chart, now.current.bars.length);
    };
    el.addEventListener('dblclick', reset);
    chart.timeScale().subscribeVisibleLogicalRangeChange((r) => {
      checkFar.current();
      if (r && r.from < 30) now.current.onEdge();
    });
    return () => {
      el.removeEventListener('pointerdown', press, true);
      el.removeEventListener('pointerup', click, true);
      el.removeEventListener('dblclick', reset);
      parts.current = null;
      chart.remove();
    };
  }, []);

  const { view, bars, tf, levels, drawings, picked, tool, showAverage } = props;

  useEffect(() => {
    const p = parts.current;
    if (!p || !bars.length) return;
    const was = drawn.current;
    const end = bars[bars.length - 1];
    const live = was.view === view && was.bars.length > 0 && bars.length - was.bars.length >= 0 && bars.length - was.bars.length <= 1
      && bars[0] === was.bars[0] && bars[was.bars.length - 2] === was.bars[was.bars.length - 2];
    if (live) {
      // Only the last candle moved.
      if (bars.length > was.bars.length) {
        const b = bars[bars.length - 2];
        p.candles.update(candle(b, tf));
        p.volumes.update(volume(b, tf));
      }
      p.candles.update(candle(end, tf));
      p.volumes.update(volume(end, tf));
    } else {
      const d = decimals(end.c);
      p.candles.applyOptions({ priceFormat: { type: 'price', precision: d, minMove: 10 ** -d } });
      p.candles.setData(bars.map((b) => candle(b, tf)));
      p.volumes.setData(bars.map((b) => volume(b, tf)));
    }
    p.avg.setData(showAverage ? average(bars, AVERAGE_OF).map((a) => ({ time: shown(a.t, tf), value: a.value })) : []);
    p.lines.set({ bars, tf });
    if (was.view !== view) {
      p.chart.priceScale('right').applyOptions({ autoScale: true });
      open(p.chart, bars.length);
    }
    drawn.current = { view, bars };
    checkFar.current();
  }, [view, bars, tf, showAverage]);

  useEffect(() => {
    const p = parts.current;
    if (!p) return;
    p.prices.forEach((l) => p.candles.removePriceLine(l));
    p.prices = levels.map((l) => p.candles.createPriceLine({ price: l.price, title: l.estimate ? `${l.label} est.` : l.label, color: LEVEL_COLOR[l.label], lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true }));
    checkFar.current();
  }, [levels]);

  useEffect(() => {
    parts.current?.lines.set({ lines: drawings, picked });
  }, [drawings, picked]);

  useEffect(() => {
    start.current = null;
    parts.current?.lines.set({ draft: null });
  }, [tool, view]);

  return <div ref={box} className={`life-ch-plot${tool ? ' is-drawing' : ''}`} role="img" aria-label={props.label} />;
}

// Both ends count as whole candles, so this is 12 of them and half a step of air.
function open(chart: IChartApi, count: number) {
  chart.timeScale().setVisibleLogicalRange({ from: count - OPENS_ON, to: count - 0.5 });
}
function stretch(lo: number, hi: number, levels: Level[]): [number, number] {
  const room = (hi - lo) * STRETCH;
  const near = levels.map((l) => l.price).filter((v) => v > lo - room && v < hi + room);
  return [Math.min(lo, ...near), Math.max(hi, ...near)];
}
function reach(bars: Candle[], levels: Level[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const b of bars) {
    if (b.l < lo) lo = b.l;
    if (b.h > hi) hi = b.h;
  }
  return stretch(lo, hi, levels);
}
