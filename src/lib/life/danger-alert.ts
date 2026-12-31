import 'server-only';
import { sendPush } from './push';
import { getOwnerId, lifeAdmin } from './supabase-admin';
import { DANGER_WORD, alertStep, dropToWipeout, money, type Danger } from './shared/investments-math';

// Sends a notification to my iPhone when a long gets closer to being wiped
// out: once when it enters the caution zone, once when it enters the danger
// zone. The cron route calls it every 5 minutes, right after refreshing prices.

// A price older than this is not worth an alarm; the run reports it instead.
const MAX_AGE_MS = 45 * 60e3;

export async function checkDanger(): Promise<{ checked: number; sent: string[]; problems: string[] }> {
  const owner = await getOwnerId();
  const { data, error } = await lifeAdmin
    .from('holdings')
    .select('id, quantity, wipeout_price, caution_below, danger_below, asset:market_assets(symbol, price:asset_prices(price, price_at))')
    .eq('owner_id', owner).eq('kind', 'long').not('wipeout_price', 'is', null).is('closed_on', null);
  if (error) throw new Error(error.message);
  const { data: lastRows, error: lastError } = await lifeAdmin.from('holding_alerts').select('holding_id, status, emailed_at').eq('owner_id', owner);
  if (lastError) throw new Error(lastError.message);
  const last = new Map((lastRows ?? []).map((r) => [r.holding_id as string, r as { status: Danger; emailed_at: string | null }]));

  const sent: string[] = [];
  const problems: string[] = [];
  for (const h of (data ?? []) as unknown as { id: string; quantity: number; wipeout_price: number; caution_below: number; danger_below: number; asset: { symbol: string; price: { price: number; price_at: string } | null } }[]) {
    const { symbol, price: p } = h.asset;
    if (!p || Date.now() - Date.parse(p.price_at) > MAX_AGE_MS) {
      problems.push(`${symbol}: no recent price`);
      continue;
    }
    const price = Number(p.price);
    const [wipeout, caution, dangerLine] = [Number(h.wipeout_price), Number(h.caution_below), Number(h.danger_below)];
    const was = last.get(h.id);
    const step = alertStep(was?.status ?? null, price, caution, dangerLine);
    if (step.send) {
      const word = DANGER_WORD[step.status];
      try {
        await sendPush({
          title: `${symbol} ${word}: ${money(price)}`,
          body: price <= wipeout
            ? `At or below the ${money(wipeout)} wipeout price on file. Check the exchange now.`
            : `A further ${dropToWipeout(price, wipeout).toFixed(1)}% drop would wipe out your long. Check the exchange: the wipeout price moves with your collateral.`,
          url: `${process.env.NEXT_PUBLIC_SITE_URL ?? ''}/life/investments`,
        });
        sent.push(`${symbol} ${step.status}`);
      } catch (e) {
        // Status not saved, so the next run tries again.
        problems.push(e instanceof Error ? e.message : String(e));
        continue;
      }
    }
    // emailed_at is when the last alert went out; alerts were first planned as email.
    const { error: saveError } = await lifeAdmin.from('holding_alerts').upsert({
      holding_id: h.id, owner_id: owner, status: step.status, price, checked_at: new Date().toISOString(),
      emailed_at: step.send ? new Date().toISOString() : was?.emailed_at ?? null,
    });
    if (saveError) problems.push(saveError.message);
  }
  return { checked: data?.length ?? 0, sent, problems };
}
