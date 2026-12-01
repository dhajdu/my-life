import { redirect } from 'next/navigation';

// My Life lives under /life; the root just sends you there.
export default function Home() {
  redirect('/life');
}
