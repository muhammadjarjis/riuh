'use client';

import type { Quiz } from '@riuh/shared';
import { addItem, moveItem, removeItem, setItem } from '@/lib/editor';
import { errId, field, FieldError, small, type Errors } from './shared';

type Props = { items: string[]; qi: number; errors: Errors; update: (f: (s: Quiz) => Quiz) => void };

export function OrderFields({ items, qi, errors, update }: Props) {
  const listPath = `questions.${qi}.items`;
  return (
    <div className="flex flex-col gap-3">
      <p className="font-bold" id={`q${qi}-items-label`}>
        Items, in the correct order (3 to 6). Players see them shuffled.
      </p>
      <ol className="flex flex-col gap-3" aria-labelledby={`q${qi}-items-label`} aria-describedby={errors[listPath] ? errId(listPath) : undefined}>
        {items.map((item, ii) => {
          const path = `${listPath}.${ii}`;
          return (
            <li key={ii} className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="grid size-10 shrink-0 place-items-center border-[3px] border-ink bg-ink font-display text-xl font-extrabold text-paper" aria-hidden>
                  {ii + 1}
                </span>
                <input
                  className={`${field} min-w-0 flex-1`}
                  aria-label={`Question ${qi + 1} item ${ii + 1}`}
                  aria-describedby={errors[path] ? errId(path) : undefined}
                  maxLength={60}
                  value={item}
                  onChange={(e) => update((s) => setItem(s, qi, ii, e.target.value))}
                />
                <button type="button" className={small} disabled={ii === 0} aria-label={`Move item ${ii + 1} of question ${qi + 1} up`} onClick={() => update((s) => moveItem(s, qi, ii, -1))}>
                  Up
                </button>
                <button type="button" className={small} disabled={ii === items.length - 1} aria-label={`Move item ${ii + 1} of question ${qi + 1} down`} onClick={() => update((s) => moveItem(s, qi, ii, 1))}>
                  Down
                </button>
                <button type="button" className={small} disabled={items.length <= 3} aria-label={`Remove item ${ii + 1} of question ${qi + 1}`} onClick={() => update((s) => removeItem(s, qi, ii))}>
                  ×
                </button>
              </div>
              <FieldError errors={errors} path={path} />
            </li>
          );
        })}
      </ol>
      <FieldError errors={errors} path={listPath} />
      <button type="button" className={`${small} self-start`} disabled={items.length >= 6} onClick={() => update((s) => addItem(s, qi))}>
        Add item
      </button>
    </div>
  );
}
