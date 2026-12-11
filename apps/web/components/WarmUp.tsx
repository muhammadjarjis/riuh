'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { SERVER_URL } from '@/lib/server';

export function WarmUp({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const res = await fetch(`${SERVER_URL}/health`, { cache: 'no-store' });
        if (res.ok) return !stop && setReady(true);
      } catch {
        // server asleep or unreachable: keep polling
      }
      if (!stop) timer = setTimeout(poll, 2000);
    };
    poll();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, []);

  if (ready) return <>{children}</>;
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <span className="warm-dots" aria-hidden />
      <p role="status" className="max-w-md text-xl font-medium">
        Waking the server… (free hosting sleeps when idle, about a minute)
      </p>
    </main>
  );
}
