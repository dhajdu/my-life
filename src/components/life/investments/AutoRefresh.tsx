'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { localTime } from '@/lib/life/shared/investments-math';

const EVERY_MS = 30e3;

// Asks the server for the page again every 30 seconds while it is on screen,
// and at once when I come back to it. `at` is when the server built the page,
// so a page that has stopped updating says so instead of looking live.
export function AutoRefresh({ at }: { at: number }) {
  const router = useRouter();
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const check = () => {
      if (document.hidden) return;
      setStuck(Date.now() - at > EVERY_MS * 4);
      router.refresh();
    };
    const back = () => {
      if (!document.hidden && Date.now() - at >= EVERY_MS) router.refresh();
    };
    const id = setInterval(check, EVERY_MS);
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('online', back);
    };
  }, [at, router]);

  return stuck ? (
    <p className="life-inv-warn life-inv-auto" role="status">Not updating since {localTime(new Date(at).toISOString())}. Check your connection, then reload.</p>
  ) : (
    <p className="life-inv-fresh life-inv-auto">Prices update by themselves every 30 seconds while this page is open.</p>
  );
}
