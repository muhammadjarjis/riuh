'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { openRoom } from '@/lib/rooms';

export function DemoButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const start = async () => {
    setBusy(true);
    setFailed(false);
    try {
      router.push(`/host/${await openRoom()}`);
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
