import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { applyProposal } from './review-apply';
import { rebuildTrips } from './trips';

// One decision on an inbox (review_queue) item, for the web page and the app.
// Approving applies the proposal with the caller's client, so RLS holds.
export async function decideInboxItem(db: SupabaseClient, ownerId: string, id: string, decision: 'approve' | 'reject') {
  if (decision === 'approve') {
    const { data: item, error } = await db.from('review_queue').select('id, proposed, status').eq('id', id).single();
    if (error || !item) throw new Error('Inbox item not found');
    if (item.status !== 'pending') return;
    const proposal = await applyProposal(db, item.proposed);
    if (proposal.after === 'rebuild_trips') await rebuildTrips(db, ownerId);
  }
  const { error } = await db
    .from('review_queue')
    .update({ status: decision === 'approve' ? 'approved' : 'rejected', resolved_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'pending');
  if (error) throw new Error(error.message);
}
