'use server';

import { revalidatePath } from 'next/cache';
import { createQuiz, deleteQuiz as dbDeleteQuiz, getQuiz, updateQuiz } from '@riuh/db';
import { quizInputSchema } from '@riuh/shared';
import { getDb } from '@/lib/db';
import { editorErrors } from '@/lib/editor';
import { signRoomToken } from '@/lib/room-token';
import { requireUser } from '@/lib/session';
import { isUuid } from '@/lib/uuid';

export type SaveResult = { ok: true; id: string } | { ok: false; errors: Record<string, string> };

export async function saveQuiz(id: string | null, input: unknown): Promise<SaveResult> {
  const user = await requireUser();
  const parsed = quizInputSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[issue.path.join('.')] ??= issue.message;
    return { ok: false, errors: editorErrors(errors) };
  }
  try {
    const db = getDb();
    if (id === null) {
      const newId = await createQuiz(db, user.id, parsed.data);
      revalidatePath('/dashboard');
      return { ok: true, id: newId };
    }
    if (!isUuid(id) || !(await updateQuiz(db, user.id, id, parsed.data))) return { ok: false, errors: { '': 'Quiz not found.' } };
    revalidatePath('/dashboard');
    return { ok: true, id };
  } catch (e) {
    console.error('saveQuiz failed', e);
    return { ok: false, errors: { '': 'Could not save. Try again.' } };
  }
}

export async function deleteQuiz(id: string): Promise<{ ok: boolean }> {
  const user = await requireUser();
  try {
    const ok = isUuid(id) && (await dbDeleteQuiz(getDb(), user.id, id));
    if (ok) revalidatePath('/dashboard');
    return { ok };
  } catch (e) {
    console.error('deleteQuiz failed', e);
    return { ok: false };
  }
}

/** Short-lived token for the game server; null when the quiz is not the caller's. */
export async function createRoomToken(quizId: string): Promise<string | null> {
  const user = await requireUser();
  if (!isUuid(quizId) || !(await getQuiz(getDb(), user.id, quizId))) return null;
  return signRoomToken(user.id, quizId);
}
