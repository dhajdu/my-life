import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { cache } from 'react';
import { refreshPrices } from './prices';
import type { Drawing } from './shared/candles';
import { position, type Asset, type Holding, type Position, type Price } from './shared/investments-math';

// What the Investments page and the strip on Today read. Holdings are changed
// only by holding_change() in the database, never from here:
// docs/architecture/life.md, "Investments".

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export type Investments = { assets: Asset[]; prices: Map<string, Price>; positions: Position[]; at: number };

// Once per request, so a page that needs prices twice refreshes them once.
const refreshOnce = cache(async () => {
  try {
    await refreshPrices();
  } catch (e) {
    // The page still opens on the last good prices, which carry their own times.
    console.error('refreshPrices', e);
  }
});

export async function getInvestments(supabase: SupabaseClient): Promise<Investments> {
  await refreshOnce();
  const [a, p, h] = await Promise.all([
    supabase.from('market_assets').select('*').order('sort_order'),
    supabase.from('asset_prices').select('*'),
    supabase.from('holdings').select('*, asset:market_assets(*)').is('closed_on', null).order('created_at'),
  ]);
  const error = a.error ?? p.error ?? h.error;
  if (error) throw new Error(error.message);
  const prices = new Map<string, Price>(
    (p.data ?? []).map((r) => [r.asset_id as string, { ...r, price: Number(r.price), change_pct: num(r.change_pct), ath: num(r.ath) } as Price]),
  );
  const positions = ((h.data ?? []) as Record<string, unknown>[]).map((r) => {
    const holding = {
      ...r,
      quantity: Number(r.quantity),
      entry_price: num(r.entry_price), cost: num(r.cost), breakeven_price: num(r.breakeven_price), leverage: num(r.leverage),
      margin: num(r.margin), wipeout_price: num(r.wipeout_price), caution_below: num(r.caution_below), danger_below: num(r.danger_below),
      maintenance_margin: num(r.maintenance_margin), stop_price: num(r.stop_price),
    } as unknown as Holding;
    return position(holding, prices.get(holding.asset.id)?.price ?? null);
  });
  return { assets: (a.data ?? []) as Asset[], prices, positions, at: Date.now() };
}

/** Every line I have drawn, on all charts. */
export async function getDrawings(supabase: SupabaseClient): Promise<Drawing[]> {
  const { data, error } = await supabase.from('chart_drawings').select('id, asset_id, kind, t1, p1, t2, p2').order('created_at');
  if (error) throw new Error(error.message);
  const secs = (v: string | null) => (v ? Date.parse(v) / 1000 : null);
  return (data ?? []).map((r) => ({ id: r.id, asset_id: r.asset_id, kind: r.kind, t1: secs(r.t1), p1: Number(r.p1), t2: secs(r.t2), p2: num(r.p2) }));
}

/** When the phone alert last looked at each long. */
export async function getAlertChecks(supabase: SupabaseClient): Promise<Map<string, string>> {
  const { data } = await supabase.from('holding_alerts').select('holding_id, checked_at');
  return new Map((data ?? []).map((r) => [r.holding_id as string, r.checked_at as string]));
}
