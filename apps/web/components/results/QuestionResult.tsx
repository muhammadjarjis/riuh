import { OptionBadge } from '@/components/host/OptionBadge';
import { barPercents } from '@/lib/results';

type Props = {
  number: number;
  prompt: string;
  options: string[];
  counts: number[];
  correctIndex: number;
};

export function QuestionResult({ number, prompt, options, counts, correctIndex }: Props) {
  const widths = barPercents(counts);
  return (
    <section className="flex flex-col gap-4 border-t-[3px] border-ink pt-6">
      <h3 className="font-display text-2xl font-extrabold">
        <span className="text-ink-soft">{number}.</span> {prompt}
      </h3>
      <ul className="flex flex-col gap-3">
        {options.map((opt, i) => {
          const correct = i === correctIndex;
          return (
            <li key={i} className="flex items-center gap-4">
              <OptionBadge index={i} />
              <div className="flex-1">
                <p className="mb-1 flex items-baseline gap-3 text-lg font-semibold">
                  {opt}
                  {correct && <span className="bg-ink px-2 py-0.5 text-base font-bold text-paper">Correct</span>}
                </p>
                <div className="h-6 border-[3px] border-ink bg-paper">
                  <div className={`h-full ${correct ? 'bg-accent' : 'bg-ink-soft'}`} style={{ width: `${widths[i] ?? 0}%` }} />
                </div>
              </div>
              <p className="w-12 text-right font-display text-3xl font-extrabold tabular-nums">{counts[i] ?? 0}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
