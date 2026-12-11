import type { Question, RevealPayload } from '@riuh/shared';
import { OptionBadge } from '@/components/host/OptionBadge';
import { MapReveal } from '@/components/host/reveal/MapReveal';
import { NumberReveal } from '@/components/host/reveal/NumberReveal';
import { OrderReveal } from '@/components/host/reveal/OrderReveal';
import { barPercents } from '@/lib/results';

type Props = { number: number; question: Question; reveal: RevealPayload; answered: number };

/** One finished question: the host reveal for its type, drawn in its final state. */
export function QuestionResult({ number, question: q, reveal, answered }: Props) {
  if (q.type === 'multiple_choice' && reveal.kind === 'choice') return <ChoiceResult number={number} prompt={q.prompt} options={q.options} counts={reveal.counts} correctIndex={reveal.correctIndex} />;
  return (
    <section className="flex flex-col gap-4 border-t-[3px] border-ink pt-6">
      <Heading number={number} prompt={q.prompt} />
      {q.type === 'number' && reveal.kind === 'number' && <NumberReveal min={q.min} max={q.max} unit={q.unit} reveal={reveal} animate={false} />}
      {q.type === 'map' && reveal.kind === 'pin' && <MapReveal reveal={reveal} animate={false} className="h-96" />}
      {q.type === 'order' && reveal.kind === 'order' && <OrderReveal reveal={reveal} answered={answered} animate={false} />}
    </section>
  );
}

const Heading = ({ number, prompt }: { number: number; prompt: string }) => (
  <h3 className="font-display text-2xl font-extrabold">
    <span className="text-ink-soft">{number}.</span> {prompt}
  </h3>
);

type ChoiceProps = { number: number; prompt: string; options: string[]; counts: number[]; correctIndex: number };

function ChoiceResult({ number, prompt, options, counts, correctIndex }: ChoiceProps) {
  const widths = barPercents(counts);
  return (
    <section className="flex flex-col gap-4 border-t-[3px] border-ink pt-6">
      <Heading number={number} prompt={prompt} />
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
