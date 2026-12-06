'use server';

import { revalidatePath } from 'next/cache';
import { requireOwner } from '@/lib/life/auth';
import { TYPES } from './options';

const BUCKET = 'life-files';

function str(fd: FormData, key: string): string | null {
  const v = fd.get(key);
  const s = typeof v === 'string' ? v.trim() : '';
  return s ? s.slice(0, 200) : null;
}

function imageFile(fd: FormData, key: string): File | null {
  const f = fd.get(key);
  if (!(f instanceof File) || f.size === 0) return null;
  if (!f.type.startsWith('image/')) throw new Error('Card photos must be images');
  return f;
}

type Supabase = Awaited<ReturnType<typeof requireOwner>>['supabase'];

async function upload(supabase: Supabase, ownerId: string, cardId: string, side: 'front' | 'back', file: File) {
  const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const path = `${ownerId}/id-cards/${cardId}-${side}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (error) throw new Error(error.message);
  return path;
}

export async function saveIdCard(fd: FormData) {
  const { supabase, user } = await requireOwner();
  const idNumber = str(fd, 'id_number');
  if (!idNumber) throw new Error('Enter the ID number');
  const type = str(fd, 'type') ?? 'other';
  if (!TYPES.includes(type as never)) throw new Error('Invalid type');
  const row = { id_number: idNumber, person: str(fd, 'person') ?? 'Me', type };

  let id = str(fd, 'id');
  let old: { image_front_path: string | null; image_back_path: string | null } = { image_front_path: null, image_back_path: null };
  if (id) {
    const { data, error } = await supabase.from('id_cards').update(row).eq('id', id).select('image_front_path, image_back_path').single();
    if (error) throw new Error(error.message);
    old = data;
  } else {
    const { data, error } = await supabase.from('id_cards').insert(row).select('id').single();
    if (error) throw new Error(error.message);
    id = data.id as string;
  }

  const front = imageFile(fd, 'front');
  const back = imageFile(fd, 'back');
  const images: { image_front_path?: string; image_back_path?: string } = {};
  if (front) images.image_front_path = await upload(supabase, user.id, id, 'front', front);
  if (back) images.image_back_path = await upload(supabase, user.id, id, 'back', back);
  if (front || back) {
    const { error } = await supabase.from('id_cards').update(images).eq('id', id);
    if (error) throw new Error(error.message);
    const stale = [front && old.image_front_path, back && old.image_back_path].filter((p): p is string => !!p);
    if (stale.length) await supabase.storage.from(BUCKET).remove(stale);
  }
  revalidatePath('/life/settings/ids');
}

export async function deleteIdCard(fd: FormData) {
  const { supabase } = await requireOwner();
  const id = str(fd, 'id');
  if (!id) return;
  const { data, error } = await supabase.from('id_cards').delete().eq('id', id).select('image_front_path, image_back_path').single();
  if (error) throw new Error(error.message);
  const paths = [data.image_front_path, data.image_back_path].filter((p): p is string => !!p);
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
  revalidatePath('/life/settings/ids');
}
