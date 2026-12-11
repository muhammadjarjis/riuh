'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createRoomToken } from '@/app/quizzes/actions';
import { openRoom } from '@/lib/rooms';

export function HostQuizButton({ quizId }: { quizId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const host = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const token = await createRoomToken(quizId);
      if (!token) throw new Error('not found');
      router.push(`/host/${await openRoom(token)}`);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <>
      <button className="btn btn-accent" disabled={busy} onClick={host}>
        {busy ? 'Opening…' : 'Host'}
      </button>
      {failed && (
        <span role="alert" className="font-semibold">
          Could not open a room.
        </span>
      )}
    </>
  );
}
