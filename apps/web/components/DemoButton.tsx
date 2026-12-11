'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SERVER_URL } from '@/lib/server';

export function DemoButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const start = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch(`${SERVER_URL}/rooms`, { method: 'POST' });
      if (!res.ok) throw new Error(String(res.status));
      const { code, hostToken } = (await res.json()) as { code: string; hostToken: string };
      sessionStorage.setItem(`riuh:host:${code}`, hostToken);
      router.push(`/host/${code}`);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <>
      <button className="btn btn-accent text-2xl" disabled={busy} onClick={start}>
        {busy ? 'Opening room…' : 'Try a demo'}
      </button>
      {failed && (
        <p role="alert" className="font-semibold">
          Could not create a room. Try again.
        </p>
      )}
    </>
  );
}
