'use client';

import type { RevealOf } from './types';
import { useShown } from './useShown';

/** `answered` = number of players (and bots) who submitted an order: the M in "N of M". */
export function OrderReveal({ reveal, answered, animate = true }: { reveal: RevealOf<'order'>; answered: number; animate?: boolean }) {
  const shown = useShown(animate);
  return (
    <ol className="still flex flex-1 flex-col justify-center gap-4">
      {reveal.items.map((item, i) => {
        const n = reveal.correctAtPosition[i] ?? 0;
        return (
          <li key={i} className="flex items-center gap-5">
            <span className="grid size-16 shrink-0 place-items-center border-[3px] border-ink bg-ink font-display text-3xl font-extrabold text-paper">{i + 1}</span>
            <div className="flex-1">
              <p className="mb-1 flex items-baseline justify-between gap-4 text-2xl font-semibold">
                <span>{item}</span>
                <span className="tabular-nums">
                  {n} of {answered} placed this right
                </span>
              </p>
              <div className="h-6 border-[3px] border-ink bg-paper">
                <div
                  className="h-full bg-accent"
                  style={{
                    width: shown && answered > 0 ? `${(n / answered) * 100}%` : 0,
                    transition: animate ? `width 800ms cubic-bezier(0.22,1,0.36,1) ${i * 150}ms` : 'none',
                  }}
                />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
