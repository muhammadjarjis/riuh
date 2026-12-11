'use client';

import { useState, useTransition } from 'react';
import { deleteQuiz } from '@/app/quizzes/actions';

export function DeleteQuizButton({ id, title }: { id: string; title: string }) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);

  const remove = () => {
    if (!window.confirm(`Delete "${title}"? Past games keep their results.`)) return;
    start(async () => setFailed(!(await deleteQuiz(id).catch(() => ({ ok: false }))).ok));
  };

  return (
    <>
      <button className="btn" disabled={pending} onClick={remove}>
        {pending ? 'Deleting…' : 'Delete'}
      </button>
      {failed && <span role="alert" className="font-semibold">Could not delete.</span>}
    </>
  );
}
