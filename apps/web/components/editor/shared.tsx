'use client';

import { useState } from 'react';

export const field = 'w-full border-[3px] border-ink bg-paper p-2 text-lg';
export const small = 'btn px-3 py-1 text-base';

export type Errors = Record<string, string>;

export const errId = (path: string) => `err-${path.replaceAll('.', '-')}`;

export function FieldError({ errors, path }: { errors: Errors; path: string }) {
  return errors[path] ? (
    <p id={errId(path)} role="alert" className="border-l-4 border-accent pl-2 font-semibold">
      {errors[path]}
    </p>
  ) : null;
}

const parse = (t: string) => (t.trim() === '' ? NaN : Number(t));

/** Number input that keeps what the author typed (including an empty box) while the model holds NaN or a number. */
export function NumInput({ label, value, onChange, errors, path, step = 'any', min, max, id }: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  errors: Errors;
  path: string;
  step?: string;
  min?: number;
  max?: number;
  id: string;
}) {
  const [draft, setDraft] = useState(String(value));
  const same = Number.isNaN(value) ? Number.isNaN(parse(draft)) : parse(draft) === value;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-bold">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode={min !== undefined && min >= 0 ? 'decimal' : undefined}
        step={step}
        min={min}
        max={max}
        className={`${field} tabular-nums`}
        value={same ? draft : Number.isNaN(value) ? '' : String(value)}
        aria-invalid={errors[path] ? true : undefined}
        aria-describedby={errors[path] ? errId(path) : undefined}
        onChange={(e) => {
          setDraft(e.target.value);
          onChange(parse(e.target.value));
        }}
      />
      <FieldError errors={errors} path={path} />
    </div>
  );
}
