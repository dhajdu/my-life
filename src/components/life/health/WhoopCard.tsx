import { disconnectWhoopAction } from '@/app/life/(app)/health/actions';
import { Card, Chip, buttonClass, primaryButtonClass } from '@/components/life/ui';
import { ago } from '@/lib/life/shared/sources';
import { DisconnectWhoopButton } from './DisconnectWhoopButton';

// What just happened, from ?whoop= after a sync, connect or disconnect.
const NOTES: Record<string, { text: string; bad?: boolean }> = {
  ok: { text: 'Synced with Whoop.' },
  error: { text: 'The Whoop sync failed. The last good data is still shown.', bad: true },
  off: { text: 'Whoop is not connected, so there was nothing to sync.', bad: true },
  connected: { text: 'Whoop is connected.' },
  'connect-error': { text: 'Whoop did not finish connecting. Try again.', bad: true },
  disconnected: { text: 'Whoop is disconnected. Your saved readings are still here.' },
  config: { text: 'Whoop is not set up: WHOOP_CLIENT_ID and WHOOP_CLIENT_SECRET are missing.', bad: true },
};

// Whoop's connection: sync now or disconnect while connected, connect when not.
export function WhoopCard({ connected, configured, lastRunAt, lastStatus, note }: {
  connected: boolean;
  configured: boolean;
  lastRunAt: string | null;
  lastStatus: string | null;
  note?: string;
}) {
  const n = note && Object.hasOwn(NOTES, note) ? NOTES[note] : null;
  const failed = connected && lastStatus?.startsWith('error');
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <h2 className="font-semibold text-navy">Whoop</h2>
          <Chip tone={connected ? 'mint' : 'gray'}>{connected ? 'Connected' : 'Not connected'}</Chip>
          <span className="text-muted">Last sync: {ago(lastRunAt, new Date().getTime()).toLowerCase()}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {connected ? (
            <>
              <form action="/api/life/whoop/sync" method="post">
                <button className={buttonClass} type="submit">Sync now</button>
              </form>
              <form action={disconnectWhoopAction}>
                <DisconnectWhoopButton />
              </form>
            </>
          ) : configured ? (
            <a href="/life/auth/whoop" className={primaryButtonClass}>Connect Whoop</a>
          ) : (
            <span className="text-sm text-muted">Not set up on this site yet.</span>
          )}
        </div>
      </div>
      {n && <p role="status" className={`mt-2 text-sm ${n.bad ? 'text-magenta' : 'text-muted'}`}>{n.text}</p>}
      {failed && <p className="mt-2 text-sm text-magenta break-words">{lastStatus}</p>}
    </Card>
  );
}
