'use server';

import { requireOwner } from '@/lib/life/auth';

// Pin or unpin a page in the nav (nav_pins), shared with the iPhone app's More screen.
export async function setPin(href: string, pinned: boolean) {
  const { supabase } = await requireOwner();
  const { error } = pinned
    ? await supabase.from('nav_pins').upsert({ href }, { onConflict: 'owner_id,href', ignoreDuplicates: true })
    : await supabase.from('nav_pins').delete().eq('href', href);
  if (error) throw new Error(error.message);
}
