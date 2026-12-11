import { OptionBadge } from '../OptionBadge';
import type { RevealOf } from './types';

export function ChoiceReveal({ options, reveal, animate = true }: { options: string[]; reveal: RevealOf<'choice'>; animate?: boolean }) {
  const max = Math.max(1, ...reveal.counts);
  return (
    <ul className="flex flex-1 flex-col justify-center gap-5">
      {options.map((opt, i) => {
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
                  className={`${animate ? 'bar-grow' : ''} h-full ${correct ? 'bg-accent' : 'bg-ink-soft'}`}
                  style={{ width: `${(count / max) * 100}%`, animationDelay: animate ? `${i * 120}ms` : undefined }}
                />
              </div>
            </div>
            <p className="w-20 text-right font-display text-5xl font-extrabold tabular-nums">{count}</p>
          </li>
        );
      })}
    </ul>
  );
}
