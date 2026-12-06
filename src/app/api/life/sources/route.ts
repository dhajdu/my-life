import { getOwnerContext } from '@/lib/life/auth';
import { whoopConfigured, whoopConnection } from '@/lib/life/whoop';

// Whoop's connection state for the iPhone app's Sources screen (Bearer token).
// The connection row is read with the service key, as on /life/sources, so
// this says only whether it exists; tokens never leave the server.
export async function POST() {
  const ctx = await getOwnerContext();
  if (!ctx) return Response.json({ error: 'Not signed in.' }, { status: 401 });
  const whoop = await whoopConnection(ctx.user.id);
  return Response.json({ whoop: { configured: whoopConfigured(), connected: !!whoop, account_email: whoop?.account_email ?? null } });
}
