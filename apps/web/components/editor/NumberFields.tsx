'use client';

import type { NumberQuestion } from '@riuh/shared';
import { errId, field, FieldError, NumInput, type Errors } from './shared';

type Props = { q: NumberQuestion; qi: number; errors: Errors; set: (fields: Partial<NumberQuestion>) => void };

export function NumberFields({ q, qi, errors, set }: Props) {
  const p = (f: string) => `questions.${qi}.${f}`;
  const id = (f: string) => `q${qi}-${f}`;
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <NumInput id={id('min')} label="Minimum" value={q.min} onChange={(min) => set({ min })} errors={errors} path={p('min')} />
        <NumInput id={id('max')} label="Maximum" value={q.max} onChange={(max) => set({ max })} errors={errors} path={p('max')} />
        <NumInput id={id('answer')} label="Correct answer" value={q.answer} onChange={(answer) => set({ answer })} errors={errors} path={p('answer')} />
        <div className="flex flex-col gap-1">
          <label htmlFor={id('unit')} className="font-bold">
            Unit (optional)
          </label>
          <input
            id={id('unit')}
            className={field}
            maxLength={12}
            value={q.unit ?? ''}
            aria-describedby={errors[p('unit')] ? errId(p('unit')) : undefined}
            onChange={(e) => set({ unit: e.target.value || undefined })}
          />
          <FieldError errors={errors} path={p('unit')} />
        </div>
      </div>
    </div>
  );
}
