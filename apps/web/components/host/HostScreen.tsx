'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { useRoom } from '@/lib/useRoom';
import { Lobby } from './Lobby';
import { QuestionView } from './QuestionView';
import { RevealView } from './RevealView';
import { LeaderboardView } from './LeaderboardView';
import { PodiumView } from './PodiumView';

const noopSubscribe = () => () => {};

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-6 p-8 text-center">
      <p className="max-w-xl font-display text-4xl font-extrabold">{children}</p>
      <Link href="/" className="btn">
        Back home
      </Link>
    </main>
  );
}

export function HostScreen({ code }: { code: string }) {
  // undefined = still hydrating, null = no token in this tab
  const token = useSyncExternalStore(
    noopSubscribe,
    () => sessionStorage.getItem(`riuh:host:${code}`),
    () => undefined,
  );
  if (token === undefined) return <main className="flex-1" />;
  if (token === null) return <Notice>This screen can only be opened by the host</Notice>;
  return <HostRoom code={code} hostToken={token} />;
}

function HostRoom({ code, hostToken }: { code: string; hostToken: string }) {
  const { snapshot, offset, offsetReady, send, error, status, replaced } = useRoom(code, { kind: 'host', hostToken });

  if (replaced) return <Notice>This game is open in another tab</Notice>;
  if (error === 'bad_token') return <Notice>This screen can only be opened by the host</Notice>;
  if (error === 'room_not_found') return <Notice>This room no longer exists</Notice>;

  const phase = snapshot?.phase;
  return (
    <main className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 p-6 lg:p-10">
      <header className="flex items-center gap-4 text-lg font-semibold">
        <span className="font-display text-3xl font-extrabold">Riuh</span>
        {snapshot && phase !== 'lobby' && (
          <span className="text-ink-soft">
            Room {snapshot.code}
            {snapshot.question && ` · Question ${snapshot.questionIndex + 1} of ${snapshot.totalQuestions}`}
          </span>
        )}
        <span className="ml-auto flex items-center gap-2 text-base text-ink-soft" role="status">
          <span className={`size-3 border-2 border-ink ${status === 'open' ? 'bg-accent' : 'bg-paper'}`} aria-hidden />
          {status === 'open' ? 'Connected' : status === 'connecting' ? 'Connecting…' : status === 'closed' ? 'Disconnected' : 'Reconnecting…'}
        </span>
        {phase && phase !== 'lobby' && phase !== 'podium' && phase !== 'ended' && (
          <button className="btn !px-3 !py-1 text-base" onClick={() => send({ type: 'host:end' })}>
            End game
          </button>
        )}
      </header>
      {!snapshot && <p className="text-2xl">Connecting to the room…</p>}
      {snapshot?.phase === 'lobby' && <Lobby snapshot={snapshot} send={send} />}
      {snapshot?.phase === 'question' && <QuestionView snapshot={snapshot} offset={offset} offsetReady={offsetReady} />}
      {snapshot?.phase === 'reveal' && <RevealView snapshot={snapshot} send={send} />}
      {snapshot?.phase === 'leaderboard' && <LeaderboardView snapshot={snapshot} send={send} />}
      {snapshot?.phase === 'podium' && <PodiumView snapshot={snapshot} send={send} />}
      {snapshot?.phase === 'ended' && (
        <div className="flex flex-1 flex-col items-center justify-center gap-6">
          <p className="font-display text-5xl font-extrabold">That&apos;s a wrap.</p>
          <Link href="/" className="btn btn-accent">
            Start another
          </Link>
        </div>
      )}
    </main>
  );
}
