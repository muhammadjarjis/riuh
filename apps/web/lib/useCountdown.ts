'use client';

import { useEffect, useState } from 'react';
import { remainingMs } from './clock';

/** Milliseconds left until `endsAt` (server time), re-rendered every 100 ms. */
export function useCountdown(endsAt: number | null, offset: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  return endsAt === null ? 0 : remainingMs(endsAt, now, offset);
}
