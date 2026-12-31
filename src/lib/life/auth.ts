import 'server-only';
import { cache } from 'react';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { createLifeClient } from './supabase-server';

function isOwnerEmail(email: string | undefined) {
  return !!email && email.toLowerCase() === process.env.LIFE_OWNER_EMAIL?.toLowerCase();
}

// The iPhone app has no cookies: it sends its Supabase access token as
// `Authorization: Bearer <jwt>`. That token makes a client that acts as the
// user, so RLS applies exactly as it does for the cookie session.
async function bearerClient() {
  const header = (await headers()).get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token.split('.').length !== 3) return null;
  const supabase = createClient(process.env.NEXT_PUBLIC_LIFE_SUPABASE_URL!, process.env.NEXT_PUBLIC_LIFE_SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { supabase, token };
}

// Returns the session client if the caller is the signed-in owner, otherwise
// null. Use in route handlers: `if (!ctx) return 401`.
// Memoised per request: the layout and the page share one auth round trip.
export const getOwnerContext = cache(async () => {
  const bearer = await bearerClient();
  if (bearer) {
    const { data: { user } } = await bearer.supabase.auth.getUser(bearer.token);
    if (!user || !isOwnerEmail(user.email)) return null;
    return { supabase: bearer.supabase, user };
  }
  const supabase = await createLifeClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !isOwnerEmail(user.email)) return null;
  return { supabase, user };
});

// For pages, layouts and server actions. Redirects anyone who is not the
// fully-authenticated owner. This is the authoritative check; proxy.ts is UX only.
export async function requireOwner() {
  const ctx = await getOwnerContext();
  if (!ctx) redirect('/life/login');
  return ctx;
}

// Bearer-secret check for machine callers (Apps Script, Health Auto Export, cron).
export function hasSecret(request: Request, envName: 'LIFE_INGEST_SECRET' | 'LIFE_GMAIL_INGEST_SECRET' | 'CRON_SECRET' | 'REVALIDATE_SECRET') {
  const expected = process.env[envName];
  const header = request.headers.get('authorization') ?? '';
  return !!expected && header === `Bearer ${expected}`;
}
