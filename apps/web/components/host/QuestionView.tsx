'use client';

import type { RoomSnapshot } from '@riuh/shared';
import { useCountdown } from '@/lib/useCountdown';
import { OptionBadge } from './OptionBadge';

export function QuestionView({ snapshot, offset, offsetReady }: { snapshot: RoomSnapshot; offset: number; offsetReady: boolean }) {
  const { question, players, endsAt } = snapshot;
  const left = useCountdown(endsAt, offset);
  if (!question) return null;
  if (question.type !== 'multiple_choice') return <p className="text-2xl font-semibold">This question type is coming soon</p>;
  const answered = players.filter((p) => p.answered).length;
  const pct = Math.min(100, (left / question.timeLimitMs) * 100);

  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex items-center gap-6">
        <div className="h-5 flex-1 border-[3px] border-ink bg-paper">
          <div className="h-full bg-accent" style={{ width: `${offsetReady ? pct : 100}%` }} />
        </div>
        <p className="w-28 text-right font-display text-6xl font-extrabold tabular-nums" aria-label="Seconds left">
          {offsetReady ? Math.ceil(left / 1000) : '–'}
        </p>
      </div>
      <h2 className="font-display text-[clamp(2.25rem,5vw,4.5rem)] font-extrabold leading-tight">{question.prompt}</h2>
      <ul className="grid flex-1 content-start gap-5 md:grid-cols-2">
        {question.options.map((opt, i) => (
          <li key={i} className="flex items-center gap-5 border-[3px] border-ink bg-paper p-4 text-[clamp(1.5rem,2.6vw,2.5rem)] font-semibold">
            <OptionBadge index={i} />
            {opt}
          </li>
        ))}
      </ul>
      <p className="text-2xl font-semibold" aria-live="polite">
        {answered} of {players.length} answered
      </p>
    </div>
  );
}
