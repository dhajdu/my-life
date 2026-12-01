import { redirect } from 'next/navigation';
import { localToday } from '@/lib/life/metrics';

export default function JournalIndex() {
  redirect(`/life/journal/${localToday()}`);
}
