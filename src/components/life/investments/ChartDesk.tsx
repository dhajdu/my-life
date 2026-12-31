'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Maximize2, Minimize2, Minus, PanelRight, Slash, Trash2 } from 'lucide-react';
import { deleteDrawing, saveDrawing } from '@/app/life/(app)/investments/chart/actions';
import { TIMEFRAMES, isTimeframe, plain, type Candle, type Drawing, type Timeframe } from '@/lib/life/shared/candles';
import { belowAth, chartHref, highName, localTime, signedPct, type Position } from '@/lib/life/shared/investments-math';
import { AVERAGE_OF, CandleChart, LEVEL_COLOR, candleTime, type Level, type Tool } from './CandleChart';
import type { Point } from './drawnLines';
import { PositionTables } from './PositionTables';
import { useCandles, useTickers } from './useMarket';

export type ChartName = {
  key: string;
  group: 'Futures' | 'Crypto' | 'Stocks' | 'Watching';
  assetId: string;
  symbol: string;
  label: string;
  sub: string;
  currency: string;
  price: number | null;
  changePct: number | null;
  /** All-time high, the same one the watch lists use. */
  ath: number | null;
  /** Bybit's symbol, for a future. */
  bybit: string | null;
  levels: Level[];
};

const GROUPS = ['Futures', 'Crypto', 'Stocks', 'Watching'] as const;
const PREFS = 'life-chart-prefs';
type Prefs = { tf: Timeframe; average: boolean; list: boolean };

function readPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS) ?? '{}');
    return { tf: isTimeframe(p.tf) ? p.tf : '4h', average: p.average === true, list: p.list !== false };
  } catch {
    return { tf: '4h', average: false, list: true };
  }
}

const sign = (currency: string) => (currency === 'USD' ? '$' : `${currency} `);
const Change = ({ pct }: { pct: number | null }) => (pct === null ? null : <span className={pct >= 0 ? 'is-up' : 'is-down'}>{signedPct(pct)}</span>);

export function ChartDesk({ names, start, positions, drawings: saved, at }: { names: ChartName[]; start: string; positions: Position[]; drawings: Drawing[]; at: number }) {
  const [key, setKey] = useState(start);
  const [prefs, setPrefs] = useState(readPrefs);
  const [tool, setTool] = useState<Tool>(null);
  const [begun, setBegun] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [drawings, setDrawings] = useState(saved);
  const [problem, setProblem] = useState<string | null>(null);
  const [hover, setHover] = useState<Candle | null>(null);
  const [far, setFar] = useState<Level[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [full, setFull] = useState(false);
  const desk = useRef<HTMLDivElement>(null);

  const { tf } = prefs;
  const name = names.find((n) => n.key === key) ?? names[0];
  const ticks = useTickers(useMemo(() => [...new Set(names.flatMap((n) => (n.bybit ? [n.bybit] : [])))].join(','), [names]));
  const { feed, failed, older } = useCandles(name.assetId, name.bybit, tf, at);

  const bars = useMemo(() => feed?.bars ?? [], [feed]);
  const bar = hover ?? bars[bars.length - 1] ?? null;
  const mine = useMemo(() => drawings.filter((d) => d.asset_id === name.assetId), [drawings, name.assetId]);

  const quote = (n: ChartName) => {
    const t = n.bybit ? ticks[n.bybit] : undefined;
    return { price: t?.last ?? n.price, pct: t?.changePct ?? n.changePct };
  };
  const { price, pct } = quote(name);
  const high = highName(name.symbol, name.ath);
  const down = price === null ? null : belowAth(price, name.ath);
  // The page hands over new arrays every 30 seconds; keep the old one while the prices in it are the same.
  const levelsText = JSON.stringify(name.levels);
  const levels = useMemo(() => JSON.parse(levelsText) as Level[], [levelsText]);

  const change = (p: Partial<Prefs>) => {
    const next = { ...prefs, ...p };
    setPrefs(next);
    try {
      localStorage.setItem(PREFS, JSON.stringify(next));
    } catch {
      // It just won't be remembered.
    }
  };
  const drop = () => {
    setTool(null);
    setBegun(false);
    setPicked(null);
    setHover(null);
  };
  const open = (k: string) => {
    setKey(k);
    drop();
    setChoosing(false);
    window.history.replaceState(null, '', chartHref(k));
  };
  const use = (t: Tool) => {
    drop();
    setTool(tool === t ? null : t);
  };

  const onDraw = useCallback(
    (kind: 'trend' | 'level', a: Point, b: Point | null) => {
      const d: Drawing = { id: crypto.randomUUID(), asset_id: name.assetId, kind, t1: b ? a.t : null, p1: a.p, t2: b?.t ?? null, p2: b?.p ?? null };
      setTool(null);
      setBegun(false);
      setProblem(null);
      setDrawings((ds) => [...ds, d]);
      saveDrawing(d).catch(() => false).then((ok) => {
        if (ok) return;
        setDrawings((ds) => ds.filter((x) => x.id !== d.id));
        setProblem('That line was not saved. Try again.');
      });
    },
    [name.assetId],
  );
  const erase = useCallback(() => {
    const d = drawings.find((x) => x.id === picked);
    if (!d) return;
    setPicked(null);
    setProblem(null);
    setDrawings((ds) => ds.filter((x) => x.id !== d.id));
    deleteDrawing(d.id).catch(() => false).then((ok) => {
      if (ok) return;
      setDrawings((ds) => [...ds, d]);
      setProblem('That line was not deleted. Try again.');
    });
  }, [drawings, picked]);

  // An iPhone can't make part of a page full screen, so there the chart covers the page instead.
  const toggleFull = async () => {
    if (full) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
      setFull(false);
      return;
    }
    setFull(true);
    if (document.fullscreenEnabled) await desk.current?.requestFullscreen().catch(() => {});
  };
  useEffect(() => {
    const left = () => {
      if (!document.fullscreenElement) setFull(false);
    };
    document.addEventListener('fullscreenchange', left);
    return () => document.removeEventListener('fullscreenchange', left);
  }, []);

  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')) return;
      if (e.key === 'Escape') {
        if (tool) {
          setTool(null);
          setBegun(false);
        } else if (picked) setPicked(null);
        else if (choosing) setChoosing(false);
        else setFull(false);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && picked) erase();
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [tool, picked, choosing, erase]);

  const onFar = useCallback((next: Level[]) => setFar((was) => (was.length === next.length && was.every((l, i) => l === next[i]) ? was : next)), []);

  const hint = tool === 'level' ? 'Choose a price on the chart.' : tool === 'trend' ? (begun ? 'Now choose where the line ends.' : 'Choose where the line starts.') : null;
  const off = price === null ? [] : far.filter((l) => levels.includes(l));

  return (
    <div ref={desk} className={`life-card life-ch${full ? ' is-full' : ''}${prefs.list ? '' : ' is-wide'}${choosing ? ' is-choosing' : ''}`}>
      <div className="life-ch-bar">
        <div className="life-ch-name">
          <h2>
            <button type="button" className="life-ch-pick" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>{name.label} <ChevronDown size={16} aria-hidden /></button>
            <span>{name.label}</span>
          </h2>
          <span>{price === null ? '—' : `${sign(name.currency)}${plain(price)}`} <Change pct={pct} /></span>
          {down !== null && <small title={high === 'ATH' ? 'ATH is the all-time high' : 'Leaves out the launch spike'}>{down < 0.05 ? `At its ${high}` : `${down.toFixed(1)}% below ${high}${high === 'ATH' ? '' : ':'} ${plain(name.ath!)}`}</small>}
        </div>
        <div className="life-ch-set" role="group" aria-label="Timeframe">
          {TIMEFRAMES.map((t) => (
            <button key={t} type="button" aria-pressed={t === tf} onClick={() => { change({ tf: t }); drop(); }}>{t}</button>
          ))}
        </div>
        <div className="life-ch-set life-ch-tools" role="group" aria-label="Chart tools">
          <button type="button" aria-pressed={tool === 'trend'} onClick={() => use('trend')}><Slash size={15} aria-hidden /> Trend line</button>
          <button type="button" aria-pressed={tool === 'level'} onClick={() => use('level')}><Minus size={15} aria-hidden /> Price line</button>
          {picked && <button type="button" onClick={erase}><Trash2 size={15} aria-hidden /> Delete line</button>}
          <button type="button" aria-pressed={prefs.average} title={`Average of the last ${AVERAGE_OF} closes`} onClick={() => change({ average: !prefs.average })}>Average</button>
          <button type="button" className="life-ch-listbtn" aria-pressed={prefs.list} onClick={() => change({ list: !prefs.list })}><PanelRight size={15} aria-hidden /> List</button>
          <button type="button" aria-pressed={full} aria-label={full ? 'Exit full screen' : 'Full screen'} onClick={toggleFull}>{full ? <Minimize2 size={15} aria-hidden /> : <Maximize2 size={15} aria-hidden />} <span className="life-ch-word">{full ? 'Exit full screen' : 'Full screen'}</span></button>
        </div>
      </div>

      <div className="life-ch-mid">
        <div className="life-ch-main">
          <p className="life-ch-read">
            {hint ?? (bar && <><span>{candleTime(bar.t, tf)}</span><span>O {plain(bar.o)}</span><span>H {plain(bar.h)}</span><span>L {plain(bar.l)}</span><span>C {plain(bar.c)}</span></>)}
          </p>
          <p className="life-ch-far">
            {off.map((l) => (
              <span key={`${l.label}${l.price}`} style={{ color: LEVEL_COLOR[l.label] }}><b>{l.label}{l.estimate && ' est.'} {plain(l.price)}</b> {l.price < price! ? '↓' : '↑'} {Math.abs(((l.price - price!) / price!) * 100).toFixed(1)}% {l.price < price! ? 'below' : 'above'}</span>
            ))}
          </p>
          <div className="life-ch-stage">
            <CandleChart
              view={`${name.key}:${tf}`} bars={bars} tf={tf} levels={levels} drawings={mine} picked={picked} tool={tool} showAverage={prefs.average}
              label={`${name.label}, ${tf} candles`} onDraw={onDraw} onStart={setBegun} onPick={setPicked} onHover={setHover} onFar={onFar} onEdge={older}
            />
            {!bars.length && <p className="life-ch-empty" role="status">{failed ? 'No candles right now. Trying again every 30 seconds.' : 'Loading candles…'}</p>}
          </div>
          {feed?.error && <p className="life-ch-note" role="status">Not updating. These candles are from {localTime(new Date(feed.at).toISOString())}.</p>}
          {name.bybit && feed?.source === 'yahoo' && !feed.error && <p className="life-ch-note">Bybit can&apos;t be reached, so this is Yahoo&apos;s price of the coin. It can differ a little from the future.</p>}
          {problem && <p className="life-ch-note" role="alert">{problem}</p>}
        </div>

        <div className="life-ch-side" role="group" aria-label="Names">
          {GROUPS.map((g) => {
            const list = names.filter((n) => n.group === g);
            return list.length > 0 && (
              <div key={g}>
                <h3>{g}</h3>
                {list.map((n) => {
                  const q = quote(n);
                  return (
                    <button key={n.key} type="button" aria-current={n.key === name.key || undefined} onClick={() => open(n.key)}>
                      <b>{n.label}</b><span>{q.price === null ? '—' : `${n.currency === 'USD' ? '' : sign(n.currency)}${plain(q.price)}`}</span>
                      <small>{n.sub}</small><Change pct={q.pct} />
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <PositionTables positions={positions} ticks={ticks} current={name.key} onOpen={open} />
    </div>
  );
}
