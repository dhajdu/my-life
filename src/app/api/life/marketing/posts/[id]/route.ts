import { revalidatePath } from 'next/cache';
import { getOwnerContext } from '@/lib/life/auth';
import { addDays, localToday } from '@/lib/life/metrics';
import { checkPost, gatePassed, loadPost, postVersion, publishPost } from '@/lib/blog/publish';
import { approvePostVersion, savePostFields, schedulePostOn, setPostStage, unpublishPostRow, unschedulePostRow } from '@/lib/blog/post-actions';

// One post's workflow for the iPhone app (Bearer token): the publish gate, and
// save, stage, approve, schedule, unschedule, publish and unpublish. The web
// editor's server actions share src/lib/blog/post-actions.ts, so both obey the
// same gate. Body: { action, fields?, stage?, date? }.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getOwnerContext();
  if (!ctx) return Response.json({ error: 'Not signed in.' }, { status: 401 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: 'Not found' }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as { action?: unknown; fields?: unknown; stage?: unknown; date?: unknown };
  const db = ctx.supabase;
  try {
    switch (body.action) {
      case 'gate': {
        const p = await loadPost(db, id);
        const checks = await checkPost(db, p);
        const approvedHere = (p.status === 'approved' || p.status === 'scheduled') && p.approved_version === postVersion(p);
        return Response.json({ checks, ready: gatePassed(checks), approvedHere, firstDate: addDays(localToday(), 1) });
      }
      case 'save':
        if (!body.fields || typeof body.fields !== 'object') return Response.json({ error: 'fields are required' }, { status: 400 });
        await savePostFields(db, id, body.fields as Record<string, unknown>);
        break;
      case 'stage':
        await setPostStage(db, id, String(body.stage ?? ''));
        break;
      case 'approve':
        await approvePostVersion(db, id);
        break;
      case 'schedule':
        await schedulePostOn(db, id, String(body.date ?? ''));
        break;
      case 'unschedule':
        await unschedulePostRow(db, id);
        break;
      case 'unpublish':
        await unpublishPostRow(db, id);
        break;
      case 'publish': {
        const result = await publishPost(db, id, 'owner');
        if (!result.ok) return Response.json({ error: result.errors.join('; ') }, { status: 400 });
        refresh(id);
        return Response.json({ ok: true, url: result.url, verified: result.verified });
      }
      default:
        return Response.json({ error: 'Unknown action' }, { status: 400 });
    }
    refresh(id);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : 'Could not save that.' }, { status: 400 });
  }
}

function refresh(id: string) {
  revalidatePath('/life/marketing', 'layout');
  revalidatePath(`/life/marketing/posts/${id}`);
}
