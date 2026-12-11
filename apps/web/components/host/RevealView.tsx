import type { ClientMessage, RoomSnapshot } from '@riuh/shared';
import { OptionBadge } from './OptionBadge';

type Props = { snapshot: RoomSnapshot; send: (m: ClientMessage) => void };

export function RevealView({ snapshot, send }: Props) {
  const { question, reveal } = snapshot;
  if (!question || !reveal) return null;
  if (question.type !== 'multiple_choice' || reveal.kind !== 'choice') return <p className="text-2xl font-semibold">This question type is coming soon</p>;
  const max = Math.max(1, ...reveal.counts);

  return (
    <div className="flex flex-1 flex-col gap-8">
      <h2 className="font-display text-[clamp(2rem,4vw,3.5rem)] font-extrabold leading-tight">{question.prompt}</h2>
      <ul className="flex flex-1 flex-col justify-center gap-5">
        {question.options.map((opt, i) => {
          const correct = i === reveal.correctIndex;
          const count = reveal.counts[i] ?? 0;
          return (
            <li key={i} className={`flex items-center gap-5 ${correct ? '' : 'opacity-70'}`}>
              <OptionBadge index={i} />
              <div className="flex-1">
                <p className="mb-1 flex items-baseline gap-3 text-2xl font-semibold">
                  {opt}
                  {correct && <span className="bg-ink px-2 py-0.5 text-lg font-bold text-paper">Correct</span>}
                </p>
                <div className="h-10 border-[3px] border-ink bg-paper">
                  <div
                    className={`bar-grow h-full ${correct ? 'bg-accent' : 'bg-ink-soft'}`}
                    style={{ width: `${(count / max) * 100}%`, animationDelay: `${i * 120}ms` }}
                  />
                </div>
              </div>
              <p className="w-20 text-right font-display text-5xl font-extrabold tabular-nums">{count}</p>
            </li>
          );
        })}
      </ul>
      <button className="btn btn-accent self-end text-2xl" onClick={() => send({ type: 'host:next' })}>
        Show leaderboard
      </button>
    </div>
  );
}
