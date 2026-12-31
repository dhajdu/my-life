import type { Coordinate, IPrimitivePaneRenderer, IPrimitivePaneView, ISeriesApi, ISeriesPrimitive, ITimeScaleApi, Logical, SeriesAttachedParameter, Time } from 'lightweight-charts';
import { positionOf, timeAt, type Candle, type Drawing, type Timeframe } from '@/lib/life/shared/candles';

// The lines I draw, painted by the chart itself so they move with it. The
// library has no drawing tools, only this hook. A point is kept as a date and a
// price and turned into a place on the chart each time it is painted.

const COLOR = '#5B3FC4';
const PICKED = '#D1458B';
/** How near a click has to be, in pixels. */
const REACH = 9;

export type Point = { t: number; p: number };
export type Draft = { a: Point; b: Point };
type Segment = [x1: number, y1: number, x2: number, y2: number];

export class DrawnLines implements ISeriesPrimitive<Time> {
  private series: ISeriesApi<'Candlestick'> | null = null;
  private scale: ITimeScaleApi<Time> | null = null;
  private update: (() => void) | null = null;
  private bars: Candle[] = [];
  private tf: Timeframe = '4h';
  private lines: Drawing[] = [];
  private picked: string | null = null;
  private draft: Draft | null = null;

  attached({ chart, series, requestUpdate }: SeriesAttachedParameter<Time>) {
    this.series = series as ISeriesApi<'Candlestick'>;
    this.scale = chart.timeScale() as ITimeScaleApi<Time>;
    this.update = requestUpdate;
  }
  detached() {
    this.series = this.scale = this.update = null;
  }

  set(v: Partial<{ bars: Candle[]; tf: Timeframe; lines: Drawing[]; picked: string | null; draft: Draft | null }>) {
    Object.assign(this, v);
    this.update?.();
  }

  // The library places whole candles only; between two, measure from the first.
  private x(t: number): number | null {
    const at = (i: number) => this.scale?.logicalToCoordinate(i as Logical) ?? null;
    const pos = positionOf(this.bars, t, this.tf);
    const [a, b] = [at(0), at(1)];
    return a === null || b === null ? null : a + pos * (b - a);
  }

  point(x: number, y: number): Point | null {
    const at = (i: number) => this.scale?.logicalToCoordinate(i as Logical) ?? null;
    const [a, b] = [at(0), at(1)];
    const p = this.series?.coordinateToPrice(y as Coordinate) ?? null;
    if (a === null || b === null || p === null || p <= 0 || !this.bars.length) return null;
    return { t: Math.round(timeAt(this.bars, (x - a) / (b - a), this.tf)), p: Number(p.toPrecision(7)) };
  }

  private segment(l: Pick<Drawing, 'kind' | 't1' | 'p1' | 't2' | 'p2'>, width: number): Segment | null {
    const y1 = this.series?.priceToCoordinate(l.p1) ?? null;
    if (y1 === null) return null;
    if (l.kind === 'level') return [0, y1, width, y1];
    const y2 = this.series?.priceToCoordinate(l.p2!) ?? null;
    const [x1, x2] = [this.x(l.t1!), this.x(l.t2!)];
    return x1 === null || x2 === null || y2 === null ? null : [x1, y1, x2, y2];
  }

  /** The line nearest to a click, if one is close enough. */
  near(x: number, y: number): string | null {
    let best = REACH;
    let id: string | null = null;
    for (const l of this.lines) {
      const s = this.segment(l, this.scale?.width() ?? 0);
      if (!s) continue;
      const [x1, y1, x2, y2] = s;
      const long = (x2 - x1) ** 2 + (y2 - y1) ** 2 || 1;
      const q = Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / long));
      const d = Math.hypot(x - x1 - q * (x2 - x1), y - y1 - q * (y2 - y1));
      if (d <= best) [best, id] = [d, l.id];
    }
    return id;
  }

  private readonly renderer: IPrimitivePaneRenderer = {
    draw: (target) =>
      target.useMediaCoordinateSpace(({ context: c, mediaSize }) => {
        const paint = (s: Segment | null, color: string, ends: boolean) => {
          if (!s) return;
          c.strokeStyle = color;
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(s[0], s[1]);
          c.lineTo(s[2], s[3]);
          c.stroke();
          if (!ends) return;
          c.fillStyle = '#fff';
          for (const [x, y] of [[s[0], s[1]], [s[2], s[3]]]) {
            c.beginPath();
            c.arc(x, y, 4, 0, Math.PI * 2);
            c.fill();
            c.stroke();
          }
        };
        for (const l of this.lines) paint(this.segment(l, mediaSize.width), l.id === this.picked ? PICKED : COLOR, l.kind === 'trend');
        if (this.draft) paint(this.segment({ kind: 'trend', t1: this.draft.a.t, p1: this.draft.a.p, t2: this.draft.b.t, p2: this.draft.b.p }, mediaSize.width), COLOR, true);
      }),
  };
  private readonly views: IPrimitivePaneView[] = [{ renderer: () => this.renderer, zOrder: () => 'top' }];
  paneViews() {
    return this.views;
  }
}
