import { NextResponse } from 'next/server';
import { getOwnerContext } from '@/lib/life/auth';
import { lifeAdmin } from '@/lib/life/supabase-admin';

// Signed URLs for private objects, for the iPhone app (Bearer token), which
// cannot hold the secret key the buckets need. As in /api/life/memories/[id]
// and /api/life/documents/[id], RLS proves each row is the owner's first.
//   { kind: 'memory-thumb' | 'memory', ids } → the memories bucket (400px or 1600px)
//   { kind: 'document', ids }               → the life-files bucket
const KINDS = {
  'memory-thumb': { table: 'memories', column: 'thumb_path', bucket: 'memories', ttl: 3600 },
  memory: { table: 'memories', column: 'storage_path', bucket: 'memories', ttl: 300 },
  document: { table: 'documents', column: 'storage_path', bucket: 'life-files', ttl: 300 },
} as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX = 1000;

export async function POST(request: Request) {
  const ctx = await getOwnerContext();
  if (!ctx) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { kind?: string; ids?: unknown };
  const kind = KINDS[body.kind as keyof typeof KINDS];
  const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === 'string' && UUID.test(x)) : [];
  if (!kind) return NextResponse.json({ error: 'Unknown kind' }, { status: 400 });
  if (ids.length === 0) return NextResponse.json({ urls: {} });
  if (ids.length > MAX) return NextResponse.json({ error: `At most ${MAX} ids` }, { status: 400 });

  const { data: rows, error } = await ctx.supabase.from(kind.table).select(`id, ${kind.column}`).in('id', ids);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const pathOf = new Map(((rows ?? []) as unknown as Record<string, string | null>[]).filter((r) => r[kind.column]).map((r) => [r[kind.column] as string, r.id as string]));
  if (pathOf.size === 0) return NextResponse.json({ urls: {} });

  const { data, error: signError } = await lifeAdmin.storage.from(kind.bucket).createSignedUrls([...pathOf.keys()], kind.ttl);
  if (signError) return NextResponse.json({ error: signError.message }, { status: 500 });
  const urls: Record<string, string> = {};
  for (const s of data ?? []) {
    const id = s.path ? pathOf.get(s.path) : undefined;
    if (id && s.signedUrl) urls[id] = s.signedUrl;
  }
  return NextResponse.json({ urls });
}
