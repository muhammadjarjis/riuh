'use client';

import { linePercent, stackRows, withinFraction } from '@/lib/reveal';
import type { RevealOf } from './types';
import { useShown } from './useShown';

const DOT = 26;
const ROW = 30;
const LINE_Y = 44; // px from the bottom of the plot to the line

type Props = { min: number; max: number; unit?: string; reveal: RevealOf<'number'>; animate?: boolean };

export function NumberReveal({ min, max, unit, reveal, animate = true }: Props) {
  const shown = useShown(animate);
  const { answer, guesses } = reveal;
  const fmt = (n: number) => `${n.toLocaleString('en-US')}${unit ? ` ${unit}` : ''}`;
  const pcts = guesses.map((g) => linePercent(g, min, max));
  const rows = stackRows(pcts, 2.2);
  const height = 120 + (Math.max(-1, ...rows) + 1) * ROW;
  const within = withinFraction(guesses, answer, 0.1, max - min);

  return (
    <div className="still flex flex-1 flex-col justify-center gap-10">
      <p className="font-display text-4xl font-extrabold" aria-live="polite">
        {within} of {guesses.length} {guesses.length === 1 ? 'player' : 'players'} within 10%
      </p>
      <div className="relative mx-16" style={{ height }} role="img" aria-label={`Number line from ${fmt(min)} to ${fmt(max)}. Correct answer ${fmt(answer)}. ${within} of ${guesses.length} guesses within 10%.`}>
        <div className="absolute left-0 right-0 h-1 bg-ink" style={{ bottom: LINE_Y }} />
        <div className="absolute h-7 w-1 bg-ink" style={{ left: 0, bottom: LINE_Y - 12 }} />
        <div className="absolute h-7 w-1 bg-ink" style={{ right: 0, bottom: LINE_Y - 12 }} />
        <span className="absolute bottom-0 left-0 -translate-x-1/2 text-2xl font-semibold tabular-nums">{fmt(min)}</span>
        <span className="absolute bottom-0 right-0 translate-x-1/2 text-2xl font-semibold tabular-nums">{fmt(max)}</span>

        {guesses.map((_, i) => (
          <span key={i} className="absolute -translate-x-1/2" style={{ left: `${pcts[i]}%`, bottom: LINE_Y + 6 + rows[i]! * ROW }}>
            <span
              className="block rounded-full border-[3px] border-ink bg-paper"
              style={{
                width: DOT,
                height: DOT,
                opacity: shown ? 1 : 0,
                transform: shown ? 'none' : 'translateY(-60px)',
                transition: animate ? `transform 450ms cubic-bezier(0.34,1.4,0.64,1) ${Math.min(i * 35, 1500)}ms, opacity 200ms ${Math.min(i * 35, 1500)}ms` : 'none',
              }}
            />
          </span>
        ))}

        <div
          className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
          style={{
            left: `${linePercent(answer, min, max)}%`,
            bottom: LINE_Y - 14,
            opacity: shown ? 1 : 0,
            transition: animate ? 'opacity 400ms 600ms' : 'none',
          }}
        >
          <span className="whitespace-nowrap bg-ink px-3 py-1 text-2xl font-bold text-paper">Answer {fmt(answer)}</span>
          <span className="w-1 flex-1 bg-ink" />
          <svg viewBox="-14 -14 28 28" className="h-7 w-7 shrink-0" aria-hidden>
            <path d="M0-12 12 0 0 12-12 0Z" fill="#ff4a1c" stroke="#111" strokeWidth="3" />
          </svg>
        </div>
      </div>
    </div>
  );
}
