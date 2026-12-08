import { getOwnerContext } from '@/lib/life/auth';
import { startRun } from '@/lib/life/supabase-admin';
import { syncWhoop, whoopConnection } from '@/lib/life/whoop';

// The Food screen's "Sync Whoop" button: pulls the last two days now, so a
// workout counts without waiting for the six-hourly cron. Owner only.
export const maxDuration = 60;

export async function POST(request: Request) {
  const ctx = await getOwnerContext();
  if (!ctx) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const back = new URL('/life/health/nutrition', request.url);
  if (!(await whoopConnection(ctx.user.id))) back.searchParams.set('whoop', 'off');
  else {
    const finish = await startRun('whoop_sync', 'whoop');
    try {
      const r = await syncWhoop(ctx.user.id, 2);
      await finish({ itemsIn: r.days, itemsOut: r.measurements });
      back.searchParams.set('whoop', 'ok');
    } catch (e) {
      await finish({ error: e instanceof Error ? e.message : String(e) });
      back.searchParams.set('whoop', 'error');
    }
  }
  return Response.redirect(back, 303);
}
