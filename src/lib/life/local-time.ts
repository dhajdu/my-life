import 'server-only';
import { lifeTimeZone } from '@/lib/life/profile';

/** A time on a page built by the server, in the owner's time zone. In the browser, use localTime in shared/investments-math. */
export function localTime(iso: string): string {
  return new Date(iso).toLocaleString('en-US', { timeZone: lifeTimeZone(), timeZoneName: 'short', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
