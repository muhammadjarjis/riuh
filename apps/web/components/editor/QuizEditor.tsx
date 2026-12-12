'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Question, Quiz } from '@riuh/shared';
import { saveQuiz } from '@/app/quizzes/actions';
import { TIME_LIMITS_MS } from '@riuh/shared';
import { OptionBadge } from '@/components/host/OptionBadge';
import {
  addOption,
  addQuestion,
  moveQuestion,
  patchQuestion,
  removeOption,
  removeQuestion,
  setOption,
  switchType,
} from '@/lib/editor';
import { MapFields } from './MapFields';
import { NumberFields } from './NumberFields';
import { OrderFields } from './OrderFields';
import { errId, field, small } from './shared';

const TYPE_LABELS: Record<Question['type'], string> = {
  multiple_choice: 'Multiple choice',
  number: 'Number',
  map: 'Map',
  order: 'Order',
};

export function QuizEditor({ id, initial, draftNotice }: { id: string | null; initial: Quiz; draftNotice?: { dropped: number } }) {
  const router = useRouter();
  const [quiz, setQuiz] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const err = (path: string) =>
    errors[path] && (
      <p id={errId(path)} role="alert" className="border-l-4 border-accent pl-2 font-semibold">
        {errors[path]}
      </p>
    );
  const update = (f: (s: Quiz) => Quiz) => setQuiz(f);

  const save = () =>
    start(async () => {
      try {
        const res = await saveQuiz(id, quiz);
        if (res.ok) router.push('/dashboard');
        else setErrors(res.errors);
      } catch {
        setErrors({ '': 'Could not save. Try again.' });
      }
    });

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6 sm:p-8">
      <h1 className="font-display text-5xl font-extrabold">{id ? 'Edit quiz' : 'New quiz'}</h1>
      {draftNotice && (
        <p role="status" className="border-[3px] border-ink border-l-8 border-l-accent bg-paper-deep p-3 font-semibold">
          AI draft — check every question before saving.
          {draftNotice.dropped > 0 && ` ${draftNotice.dropped} ${draftNotice.dropped === 1 ? 'question was' : 'questions were'} dropped.`}
        </p>
      )}
      {err('')}

      <label className="flex flex-col gap-1 text-lg font-bold">
        Title
        <input
          className={field}
          aria-label="Title"
          value={quiz.title}
          maxLength={80}
          onChange={(e) => update((s) => ({ ...s, title: e.target.value }))}
        />
        {err('title')}
      </label>

      {quiz.questions.map((q, qi) => (
        <fieldset key={qi} className="flex flex-col gap-4 border-[3px] border-ink bg-paper-deep p-4">
          <legend className="bg-paper px-2 font-display text-xl font-extrabold">Question {qi + 1}</legend>
          <label className="flex flex-col gap-1 font-bold">
            Type
            <select className={field} aria-label={`Question ${qi + 1} type`} value={q.type} onChange={(e) => update((s) => switchType(s, qi, e.target.value as Question['type']))}>
              {(Object.keys(TYPE_LABELS) as Question['type'][]).map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 font-bold">
            Question
            <textarea
              className={field}
              aria-label={`Question ${qi + 1} prompt`}
              rows={2}
              maxLength={200}
              value={q.prompt}
              onChange={(e) =>
                update((s) => ({ ...s, questions: s.questions.map((x, i) => (i === qi ? { ...x, prompt: e.target.value } : x)) }))
              }
            />
            {err(`questions.${qi}.prompt`)}
          </label>

          {q.type === 'number' && <NumberFields q={q} qi={qi} errors={errors} set={(f) => update((s) => patchQuestion(s, qi, f))} />}
          {q.type === 'map' && <MapFields q={q} qi={qi} errors={errors} set={(f) => update((s) => patchQuestion(s, qi, f))} />}
          {q.type === 'order' && <OrderFields items={q.items} qi={qi} errors={errors} update={update} />}

          {q.type === 'multiple_choice' && (
          <div className="flex flex-col gap-3" role="radiogroup" aria-label={`Question ${qi + 1} correct answer`}>
            {q.options.map((o, oi) => (
              <div key={oi} className="flex flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="hidden sm:block">
                    <OptionBadge index={oi} />
                  </span>
                  <input
                    className={field}
                    aria-label={`Question ${qi + 1} option ${'ABCD'[oi]}`}
                    maxLength={80}
                    value={o}
                    onChange={(e) => update((s) => setOption(s, qi, oi, e.target.value))}
                  />
                  <label className="flex shrink-0 items-center gap-1 font-bold">
                    <input
                      type="radio"
                      name={`correct-${qi}`}
                      aria-label={`Option ${'ABCD'[oi]} is the correct answer`}
                      className="size-5 accent-[#111]"
                      checked={q.correctIndex === oi}
                      onChange={() =>
                        update((s) => ({
                          ...s,
                          questions: s.questions.map((x, i) => (i === qi ? { ...x, correctIndex: oi } : x)),
                        }))
                      }
                    />
                    Correct
                  </label>
                  <button
                    type="button"
                    className={small}
                    disabled={q.options.length <= 2}
                    aria-label={`Remove option ${'ABCD'[oi]} of question ${qi + 1}`}
                    onClick={() => update((s) => removeOption(s, qi, oi))}
                  >
                    ×
                  </button>
                </div>
                {err(`questions.${qi}.options.${oi}`)}
              </div>
            ))}
            {err(`questions.${qi}.options`)}
            {err(`questions.${qi}.correctIndex`)}
            <button type="button" className={`${small} self-start`} disabled={q.options.length >= 4} onClick={() => update((s) => addOption(s, qi))}>
              Add option
            </button>
          </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="flex flex-col gap-1 font-bold">
              Time limit
              <select
                className={field}
                value={q.timeLimitMs}
                onChange={(e) =>
                  update((s) => ({
                    ...s,
                    questions: s.questions.map((x, i) => (i === qi ? { ...x, timeLimitMs: Number(e.target.value) } : x)),
                  }))
                }
              >
                {TIME_LIMITS_MS.map((ms) => (
                  <option key={ms} value={ms}>
                    {ms / 1000} s
                  </option>
                ))}
              </select>
              {err(`questions.${qi}.timeLimitMs`)}
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={small} disabled={qi === 0} onClick={() => update((s) => moveQuestion(s, qi, -1))}>
                Move up
              </button>
              <button
                type="button"
                className={small}
                disabled={qi === quiz.questions.length - 1}
                onClick={() => update((s) => moveQuestion(s, qi, 1))}
              >
                Move down
              </button>
              <button type="button" className={small} disabled={quiz.questions.length <= 1} onClick={() => update((s) => removeQuestion(s, qi))}>
                Remove question
              </button>
            </div>
          </div>
        </fieldset>
      ))}
      {err('questions')}

      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="btn" disabled={quiz.questions.length >= 30} onClick={() => update(addQuestion)}>
          Add question
        </button>
        <button type="button" className="btn btn-accent text-xl" disabled={pending} onClick={save}>
          {pending ? 'Saving…' : 'Save'}
        </button>
        <Link href="/dashboard" className="font-bold underline decoration-accent decoration-4 underline-offset-4">
          Cancel
        </Link>
      </div>
    </main>
  );
}
