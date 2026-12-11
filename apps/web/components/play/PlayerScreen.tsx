'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import type { AnswerValue, RoomSnapshot } from '@riuh/shared';
import { useRoom } from '@/lib/useRoom';
import { useCountdown } from '@/lib/useCountdown';
import { canAnswer, isValidNickname } from '@/lib/play';
import { ChoiceAnswer } from '@/components/play/answers/ChoiceAnswer';
import { NumberAnswer } from '@/components/play/answers/NumberAnswer';
import { MapAnswer } from '@/components/play/answers/MapAnswer';
import { OrderAnswer } from '@/components/play/answers/OrderAnswer';

const JOIN_ERRORS: Record<string, string> = {
  room_full: 'This room is full.',
  nickname_taken: 'That name is taken. Pick another.',
  bad_token: 'Your seat expired. Pick a name to rejoin.',
};

function Notice({ children, href, label }: { children: ReactNode; href: string; label: string }) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 p-6 text-center">
      <p className="font-display text-4xl font-extrabold">{children}</p>
      <Link href={href} className="btn min-h-12">
        {label}
      </Link>
    </main>
  );
}

function NicknameForm({ error, onSubmit }: { error: string | null; onSubmit: (nick: string) => void }) {
  const [nick, setNick] = useState('');
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-6">
      <h1 className="font-display text-5xl font-extrabold leading-none">Pick a name</h1>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (isValidNickname(nick)) onSubmit(nick.trim());
        }}
      >
        <label htmlFor="nick" className="text-lg font-semibold">
          Nickname
        </label>
        <input
          id="nick"
          value={nick}
          onChange={(e) => setNick(e.target.value)}
          maxLength={20}
          autoComplete="off"
          className="h-16 border-[3px] border-ink bg-paper px-4 text-2xl font-semibold"
        />
        {error && JOIN_ERRORS[error] && (
          <p role="alert" className="font-semibold">
            {JOIN_ERRORS[error]}
          </p>
        )}
        <button className="btn btn-accent min-h-14 text-xl" disabled={!isValidNickname(nick)}>
          Let me in
        </button>
      </form>
    </main>
  );
}

export function PlayerScreen({ code }: { code: string }) {
  const [nickname, setNickname] = useState<string>();
  const { snapshot, offset, offsetReady, send, error, status, needsNickname, replaced } = useRoom(code, { kind: 'player', nickname });

  if (replaced) {
    return (
      <Notice href="/" label="Back home">
        This game is open in another tab
      </Notice>
    );
  }
  if (error === 'room_not_found') {
    return (
      <Notice href="/play" label="Try another code">
        No game with that code
      </Notice>
    );
  }
  if (error === 'game_over') {
    return (
      <Notice href="/" label="Back home">
        This game has ended
      </Notice>
    );
  }
  if (status === 'closed') {
    return (
      <Notice href="/" label="Back home">
        Disconnected
      </Notice>
    );
  }
  if (needsNickname && !snapshot?.you) return <NicknameForm error={error} onSubmit={setNickname} />;

  const banner = status !== 'open' ? 'Reconnecting…' : snapshot && !snapshot.hostConnected ? 'Waiting for host…' : null;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5 p-5">
      {banner && (
        <p role="status" className="border-[3px] border-ink bg-accent px-3 py-2 text-center font-bold">
          {banner}
        </p>
      )}
      {!snapshot?.you ? (
        <p className="m-auto font-display text-3xl font-extrabold">Joining…</p>
      ) : (
        <Phase snapshot={snapshot} you={snapshot.you} status={status} offset={offset} offsetReady={offsetReady} send={send} />
      )}
    </main>
  );
}

type You = NonNullable<RoomSnapshot['you']>;

function Phase({
  snapshot,
  you,
  status,
  offset,
  offsetReady,
  send,
}: {
  snapshot: RoomSnapshot;
  you: You;
  status: string;
  offset: number;
  offsetReady: boolean;
  send: ReturnType<typeof useRoom>['send'];
}) {
  const me = snapshot.players.find((p) => p.id === you.playerId);
  const rank = snapshot.ranking.find((r) => r.id === you.playerId)?.rank;

  switch (snapshot.phase) {
    case 'lobby':
      return (
        <Centered title="You're in">
          <p className="text-xl">Watch the big screen.</p>
          {me && <p className="font-display text-3xl font-extrabold">{me.nickname}</p>}
        </Centered>
      );
    case 'question':
      return <Question key={snapshot.questionIndex} snapshot={snapshot} you={you} status={status} offset={offset} offsetReady={offsetReady} send={send} />;
    case 'reveal': {
      const { reveal } = snapshot;
      const points = reveal?.points[you.playerId] ?? 0;
      const answered = you.answered !== null;
      const title =
        reveal?.kind === 'choice'
          ? you.answered?.kind === 'choice' && you.answered.index === reveal.correctIndex
            ? 'Correct'
            : answered
              ? 'Not quite'
              : 'Too slow'
          : !answered
            ? 'Too slow'
            : points >= 900
              ? 'Spot on'
              : points > 0
                ? 'Close'
                : 'Missed';
      return (
        <Centered title={title}>
          <p className={`font-display text-6xl font-extrabold tabular-nums ${points > 0 ? 'bg-accent px-3' : ''}`}>+{points}</p>
          <p className="text-xl">Score {you.score}</p>
        </Centered>
      );
    }
    case 'leaderboard':
      return (
        <Centered title={rank ? `You're #${rank}` : 'Leaderboard'}>
          <p className="font-display text-6xl font-extrabold tabular-nums">{you.score}</p>
          <p className="text-xl">points</p>
        </Centered>
      );
    case 'podium':
      return (
        <Centered title={rank ? `You finished #${rank}` : 'Final results'}>
          <p className="font-display text-6xl font-extrabold tabular-nums">{you.score}</p>
          <p className="text-xl">points</p>
        </Centered>
      );
    default:
      return (
        <Centered title="That's a wrap">
          <Link href="/" className="btn min-h-12">
            Back home
          </Link>
        </Centered>
      );
  }
}

function Centered({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <h1 className="font-display text-4xl font-extrabold">{title}</h1>
      {children}
    </div>
  );
}

function Question({
  snapshot,
  you,
  status,
  offset,
  offsetReady,
  send,
}: {
  snapshot: RoomSnapshot;
  you: You;
  status: string;
  offset: number;
  offsetReady: boolean;
  send: ReturnType<typeof useRoom>['send'];
}) {
  const { question, endsAt, questionIndex } = snapshot;
  const left = useCountdown(endsAt, offset);
  // Optimistic only; `you.answered` is authoritative.
  const [pending, setPending] = useState<AnswerValue | null>(null);
  // A tap sent before a drop may be lost: forget it unless the server confirms it.
  const [prevStatus, setPrevStatus] = useState(status);
  if (prevStatus !== status) {
    setPrevStatus(status);
    if (status !== 'open') setPending(null);
  }
  if (!question) return null;
  const confirmed = you.answered !== null;
  const current = you.answered ?? pending;
  const locked = !canAnswer(status, offsetReady, left, current);
  const submit = (answer: AnswerValue) => {
    if (send({ type: 'player:answer', questionIndex, answer })) setPending(answer);
  };

  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center gap-3">
        <div className="h-4 flex-1 border-[3px] border-ink bg-paper">
          <div className="h-full bg-accent" style={{ width: `${offsetReady ? Math.min(100, (left / question.timeLimitMs) * 100) : 100}%` }} />
        </div>
        <p className="w-12 text-right font-display text-3xl font-extrabold tabular-nums" aria-label="Seconds left">
          {offsetReady ? Math.ceil(left / 1000) : '–'}
        </p>
      </div>
      <h2 className="font-display text-2xl font-extrabold leading-tight">{question.prompt}</h2>
      {question.type === 'multiple_choice' && (
        <ChoiceAnswer
          options={question.options}
          chosen={current?.kind === 'choice' ? current.index : null}
          disabled={locked}
          onAnswer={(index) => submit({ kind: 'choice', index })}
        />
      )}
      {question.type === 'number' && (
        <NumberAnswer min={question.min} max={question.max} unit={question.unit} disabled={locked} onSubmit={(value) => submit({ kind: 'number', value })} />
      )}
      {question.type === 'map' && <MapAnswer disabled={locked} onSubmit={(lat, lng) => submit({ kind: 'pin', lat, lng })} />}
      {question.type === 'order' && <OrderAnswer items={question.items} disabled={locked} onSubmit={(order) => submit({ kind: 'order', order })} />}
      <p className="text-center text-lg font-semibold" aria-live="polite">
        {confirmed ? 'Answer locked in' : pending !== null ? 'Sending…' : ''}
      </p>
    </div>
  );
}
