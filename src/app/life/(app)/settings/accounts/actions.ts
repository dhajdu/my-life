'use server';

import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/life/auth';
import { localToday } from '@/lib/life/metrics';
import { loginProblem } from '@/lib/life/shared/settings';

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, 500) : null;
}

// The checks (including turning away card and account numbers) are shared
// with the iPhone app: loginProblem in src/lib/life/shared/settings.ts.
export async function saveLogin(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'id');
  const name = str(fd, 'name');
  const category = str(fd, 'category') ?? 'other';
  const status = str(fd, 'status') ?? 'active';
  const last4 = str(fd, 'card_last4');
  const expires = str(fd, 'card_expires');
  const login = str(fd, 'login');
  const notes = str(fd, 'notes');
  const problem = loginProblem({ name, category, status, card_last4: last4, card_expires: expires, login, notes });
  if (problem || !name) throw new Error(problem ?? 'Give the account a name');

  const row = {
    name,
    entity: str(fd, 'entity') ?? 'Personal',
    category,
    status,
    login,
    url: str(fd, 'url'),
    vault_ref: str(fd, 'vault_ref'),
    has_2fa: fd.get('has_2fa') === 'on',
    card_last4: last4,
    card_expires: expires ? `${expires}-01` : null,
    member_number: str(fd, 'member_number'),
    notes,
    checked_on: localToday(),
  };
  const { error } = id ? await supabase.from('logins').update(row).eq('id', id) : await supabase.from('logins').insert(row);
  if (error) throw new Error(error.message);
  revalidatePath('/life/settings/accounts');
}

export async function deleteLogin(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'id');
  if (!id) return;
  const { error } = await supabase.from('logins').delete().eq('id', id);
  if (error) throw new Error(error.message);
  revalidatePath('/life/settings/accounts');
}
