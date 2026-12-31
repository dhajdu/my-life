'use server';

import { redirect } from 'next/navigation';
import { requireOwner } from '@/lib/life/auth';
import { disconnectWhoop } from '@/lib/life/whoop';

export async function disconnectWhoopAction() {
  const { user } = await requireOwner();
  await disconnectWhoop(user.id);
  redirect('/life/health?whoop=disconnected');
}
