import type { Metadata } from 'next';
import { requireOwner } from '@/lib/life/auth';
import { UpcomingView } from '@/components/life/travel/UpcomingView';
import { loadLiveTravel } from '@/components/life/travel/data';
import { entryForTrip } from '@/components/life/travel/entry';
import { todayKey } from '@/components/life/travel/format';

export const metadata: Metadata = { title: 'Travel', robots: { index: false, follow: false } };

export default async function TravelUpcomingPage() {
  const { supabase } = await requireOwner();
  const today = todayKey();
  const { current, upcoming, legs } = await loadLiveTravel(supabase, today);
  const entry = upcoming[0] ? await entryForTrip(supabase, upcoming[0]) : [];
  return <UpcomingView trips={upcoming} legs={legs} entry={entry} today={today} hasCurrent={current !== null} />;
}
