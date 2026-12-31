'use client';

import { useFormStatus } from 'react-dom';
import { buttonClass } from '@/components/life/ui';

// Asks first: reconnecting means signing in to Whoop again.
export function DisconnectWhoopButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonClass}
      onClick={(e) => {
        if (!confirm('Disconnect Whoop? New readings stop, and the ones already saved stay.')) e.preventDefault();
      }}
    >
      {pending ? 'Disconnecting…' : 'Disconnect'}
    </button>
  );
}
