'use client';

import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import type { FormEvent } from 'react';
import type { Quiz } from '@riuh/shared';
import { generateQuizAction } from '@/app/quizzes/generate/actions';
import { QuizEditor } from '@/components/editor/QuizEditor';
import { field } from '@/components/editor/shared';

const TYPES = [
  ['multiple_choice', 'Multiple choice'],
  ['number', 'Number'],
  ['map', 'Map'],
  ['order', 'Order'],
] as const;

type Draft = { quiz: Quiz; dropped: number };
type Failure = { error: string; field?: 'source' | 'count' | 'types' };

export function GenerateForm() {
  const [kind, setKind] = useState<'topic' | 'url'>('topic');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [pending, start] = useTransition();

  // Unsaved draft: warn on reload/close. Unmounts (after save or cancel) remove it.
  useEffect(() => {
    if (!draft) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [draft]);

  if (draft) return <QuizEditor id={null} initial={draft.quiz} draftNotice={{ dropped: draft.dropped }} />;

  // onSubmit (not a form action): React 19 resets uncontrolled fields after an action, losing the host's input on error.
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      setFailure(null);
      try {
        const res = await generateQuizAction(fd);
        if (res.ok) setDraft({ quiz: res.quiz, dropped: res.dropped });
        else setFailure(res);
      } catch {
        setFailure({ error: 'Something went wrong. Try again.' });
      }
    });
  };

  const bad = (f: Failure['field']) => (failure?.field === f ? { 'aria-invalid': true, 'aria-describedby': `gen-err-${f}` } : {});
  const fail = (f: Failure['field'] | undefined) =>
    failure && failure.field === f && (
      <p id={`gen-err-${f ?? 'form'}`} role="alert" className="border-l-4 border-accent pl-2 font-semibold">
        {failure.error}
      </p>
    );

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6 sm:p-8">
      <h1 className="font-display text-5xl font-extrabold">Generate with AI</h1>
      <form onSubmit={submit} className="flex flex-col gap-6" aria-busy={pending}>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-lg font-bold">Start from</legend>
          <div className="flex gap-6 font-bold">
            {(['topic', 'url'] as const).map((k) => (
              <label key={k} className="flex items-center gap-2">
                <input type="radio" name="kind" value={k} className="size-5 accent-[#111]" checked={kind === k} onChange={() => {
                    setKind(k);
                    setFailure(null);
                  }} />
                {k === 'topic' ? 'A topic' : 'A web page'}
              </label>
            ))}
          </div>
        </fieldset>

        {kind === 'topic' ? (
          <label className="flex flex-col gap-1 text-lg font-bold">
            Topic
            <textarea name="topic" rows={3} minLength={3} maxLength={300} required className={field} {...bad('source')} />
          </label>
        ) : (
          <label className="flex flex-col gap-1 text-lg font-bold">
            Page URL
            <input name="url" type="url" required placeholder="https://" className={field} {...bad('source')} />
          </label>
        )}
        {fail('source')}

        <label className="flex flex-col gap-1 text-lg font-bold">
          Number of questions
          <input name="count" type="number" min={5} max={15} defaultValue={8} required className={`${field} max-w-32 tabular-nums`} {...bad('count')} />
          {fail('count')}
        </label>

        <fieldset className="flex flex-col gap-2" {...bad('types')}>
          <legend className="text-lg font-bold">Question types</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-2 font-bold">
            {TYPES.map(([value, label]) => (
              <label key={value} className="flex items-center gap-2">
                <input type="checkbox" name="types" value={value} defaultChecked className="size-5 accent-[#111]" />
                {label}
              </label>
            ))}
          </div>
          {fail('types')}
        </fieldset>

        {fail(undefined)}
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" className="btn btn-accent text-xl" disabled={pending}>
            {pending ? 'Writing your quiz…' : 'Generate quiz'}
          </button>
          <Link href="/dashboard" className="font-bold underline decoration-accent decoration-4 underline-offset-4">
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}
