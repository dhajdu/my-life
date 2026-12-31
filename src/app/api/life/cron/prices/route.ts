import { hasSecret } from '@/lib/life/auth';
import { checkDanger } from '@/lib/life/danger-alert';
import { refreshPrices } from '@/lib/life/prices';
import { getPushTokens } from '@/lib/life/push';
import { startRun } from '@/lib/life/supabase-admin';

// Every 5 minutes: refresh market prices, then notify my iPhone if a long has moved
// into the caution or danger zone.
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!hasSecret(request, 'CRON_SECRET')) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  try {
    const prices = await refreshPrices();
    const alerts = await checkDanger();
    // 288 runs a day: only the ones that did or missed something are recorded.
    if (alerts.sent.length || alerts.problems.length) {
      await (await startRun('danger_alert'))({ itemsIn: alerts.checked, itemsOut: alerts.sent.length, error: alerts.problems.join('; ') || undefined });
    }
    // phones: how many would get an alert, known before one is needed.
    return Response.json({ prices, alerts, phones: (await getPushTokens()).length }, { status: alerts.problems.length ? 500 : 200 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await (await startRun('danger_alert'))({ error: msg });
    return Response.json({ error: msg }, { status: 500 });
  }
}
