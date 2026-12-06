import { redirect } from 'next/navigation';

// Month reviews live in the goals track record now: each month's card there
// shows its grades and headline and opens the month's review.
export default function ReviewsPage() {
  redirect('/life/goals/record');
}
