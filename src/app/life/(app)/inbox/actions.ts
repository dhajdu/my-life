'use server';

import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/life/auth';
import { decideInboxItem } from '@/lib/life/inbox';

export async function approveItem(formData: FormData) {
  const { supabase, user } = await requireOwner();
  await decideInboxItem(supabase, user.id, String(formData.get('id') ?? ''), 'approve');
  revalidatePath('/life', 'layout');
}

export async function rejectItem(formData: FormData) {
  const { supabase, user } = await requireOwner();
  await decideInboxItem(supabase, user.id, String(formData.get('id') ?? ''), 'reject');
  revalidatePath('/life', 'layout');
}
