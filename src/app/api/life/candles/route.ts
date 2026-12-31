import { NextResponse, type NextRequest } from 'next/server';
import { getOwnerContext } from '@/lib/life/auth';
import { yahooCandles } from '@/lib/life/candles';
import { isTimeframe } from '@/lib/life/shared/candles';

// GET ?asset=<market_assets id>&tf=4h[&tail=1]: that name's candles, oldest first.
export async function GET(request: NextRequest) {
  const ctx = await getOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const q = request.nextUrl.searchParams;
  const asset = q.get('asset') ?? '';
  const tf = q.get('tf');
  if (!/^[0-9a-f-]{36}$/i.test(asset) || !isTimeframe(tf)) return NextResponse.json({ error: 'bad request' }, { status: 400 });

  const { data, error } = await ctx.supabase.from('market_assets').select('yahoo_symbol').eq('id', asset).maybeSingle();
  if (error) return NextResponse.json({ error: 'lookup failed' }, { status: 500 });
  if (!data?.yahoo_symbol) return NextResponse.json({ error: 'not found' }, { status: 404 });

  const bars = await yahooCandles(data.yahoo_symbol, tf, q.get('tail') === '1');
  if (!bars) return NextResponse.json({ error: 'no candles' }, { status: 502 });
  // Rows, not objects: a long history is a third of the size.
  return NextResponse.json({ bars: bars.map((b) => [b.t, b.o, b.h, b.l, b.c, b.v]) }, { headers: { 'Cache-Control': 'private, no-store' } });
}
