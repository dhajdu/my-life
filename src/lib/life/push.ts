import 'server-only';
import { getOwnerId, lifeAdmin } from './supabase-admin';
import { pushTokens } from './shared/push-tokens';

// Notifications to my iPhone, through Expo's push service. The app stores its
// push token on my Supabase Auth user (mobile/src/lib/push.ts).

const EXPO = 'https://exp.host/--/api/v2/push';
type Ticket = { status: 'ok' | 'error'; id?: string; message?: string; details?: { error?: string } };

async function expo<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${EXPO}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Notification failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return ((await res.json()) as { data: T }).data;
}

export async function getPushTokens(): Promise<string[]> {
  const { data, error } = await lifeAdmin.auth.admin.getUserById(await getOwnerId());
  if (error) throw error;
  return pushTokens(data.user.user_metadata);
}

// Resolves once at least one phone has it, as far as Expo and Apple say within
// a few seconds. Throws otherwise, so the caller can try again.
export async function sendPush(msg: { title: string; body: string; url: string }): Promise<void> {
  const tokens = await getPushTokens();
  if (!tokens.length) throw new Error('No iPhone is set up for notifications: open the My Life app and allow them');
  const tickets = await expo<Ticket[]>('send', tokens.map((to) => ({ to, title: msg.title, body: msg.body, data: { url: msg.url }, sound: 'default', priority: 'high' })));
  const accepted = tickets.flatMap((t) => (t.status === 'ok' && t.id ? [t.id] : []));
  const problems = tickets.flatMap((t) => (t.status === 'error' ? [t.message ?? 'unknown error'] : []));

  let failed = 0;
  if (accepted.length) {
    // Apple's refusals only show in the receipts. One that is not ready yet, or
    // cannot be read, counts as sent: a repeat every 5 minutes would be worse.
    await new Promise((r) => setTimeout(r, 5_000));
    const receipts = await expo<Record<string, Ticket>>('getReceipts', { ids: accepted }).catch(() => ({}) as Record<string, Ticket>);
    for (const r of Object.values(receipts)) {
      if (r.status !== 'error') continue;
      failed++;
      problems.push(r.message ?? 'unknown error');
    }
  }
  if (problems.length) console.error('sendPush', problems);
  if (accepted.length - failed < 1) throw new Error(`Notification failed: ${problems.join('; ')}`);
}
