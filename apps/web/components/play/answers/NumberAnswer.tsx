'use client';

import { useState } from 'react';
import { numberStep, roundToStep } from '@/lib/play';

export function NumberAnswer({
  min,
  max,
  unit,
  disabled,
  onSubmit,
}: {
  min: number;
  max: number;
  unit?: string;
  disabled: boolean;
  onSubmit: (value: number) => void;
}) {
  const step = numberStep(min, max);
  const [text, setText] = useState(String(roundToStep((min + max) / 2, step)));
  const value = text.trim() === '' ? NaN : Number(text);
  const valid = Number.isFinite(value) && value >= min && value <= max;

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid && !disabled) onSubmit(value);
      }}
    >
      <label htmlFor="num-input" className="text-lg font-semibold">
        Your answer
      </label>
      <div className="flex items-center gap-3">
        <input
          id="num-input"
          type="number"
          inputMode={min < 0 ? undefined : 'decimal'}
          min={min}
          max={max}
          step="any"
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          className="h-16 w-full min-w-0 border-[3px] border-ink bg-paper px-4 font-display text-3xl font-extrabold tabular-nums"
        />
        {unit && <span className="text-2xl font-bold">{unit}</span>}
      </div>
      <input
        type="range"
        aria-label="Answer slider"
        min={min}
        max={max}
        step={step}
        value={valid ? value : (min + max) / 2}
        disabled={disabled}
        onChange={(e) => setText(String(roundToStep(Number(e.target.value), step)))}
        className="h-10 w-full accent-accent"
      />
      <p className="flex justify-between text-sm font-semibold tabular-nums">
        <span>{min}</span>
        <span>{max}</span>
      </p>
      {!valid && !disabled && (
        <p role="alert" className="font-semibold">
          Enter a number from {min} to {max}.
        </p>
      )}
      <button className="btn btn-accent min-h-14 text-xl" disabled={disabled || !valid}>
        Lock in
      </button>
    </form>
  );
}
