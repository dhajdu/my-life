import { getOwnerContext } from '@/lib/life/auth';
import { decideInboxItem } from '@/lib/life/inbox';

// Approve or reject one inbox item. Used by the iPhone app (Bearer token);
// the web page uses the server actions, which share decideInboxItem.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getOwnerContext();
  if (!ctx) return Response.json({ error: 'Not signed in.' }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'Not found' }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { decision?: unknown };
  if (body.decision !== 'approve' && body.decision !== 'reject') return Response.json({ error: 'decision must be approve or reject' }, { status: 400 });
  try {
    await decideInboxItem(ctx.supabase, ctx.user.id, id, body.decision);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Could not save that.' }, { status: 400 });
  }
}
