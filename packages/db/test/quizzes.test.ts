import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { demoQuiz, type QuizInput } from '@riuh/shared';
import { questions, createQuiz, deleteQuiz, getQuiz, listQuizzes, quizzes, updateQuiz, user, type Db } from '../src/index';
import { createTestDb } from './helpers';

const mkUser = (db: Db, id: string) =>
  db.insert(user).values({ id, name: id, email: `${id}@x.test` });
const q = (prompt: string) => ({ ...demoQuiz.questions[0], prompt });
const quiz = (n: number, title = 'T'): QuizInput => ({
  title,
  questions: Array.from({ length: n }, (_, i) => q(`Q${i}`)),
});

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await mkUser(db, 'u1');
  await mkUser(db, 'u2');
});

describe('quizzes', () => {
  it('round-trips with questions in order', async () => {
    const id = await createQuiz(db, 'u1', demoQuiz);
    expect(await getQuiz(db, 'u1', id)).toEqual({ id, ...demoQuiz });
  });

  it('loads a step-2 style row with the old payload', async () => {
    const id = await createQuiz(db, 'u1', quiz(1));
    await db.update(questions).set({ payload: { options: ['a', 'b'], correctIndex: 1 } }).where(eq(questions.quizId, id));
    expect((await getQuiz(db, 'u1', id))!.questions[0]).toEqual({
      type: 'multiple_choice', prompt: 'Q0', options: ['a', 'b'], correctIndex: 1, timeLimitMs: 20000,
    });
  });

  it('hides quizzes from other owners', async () => {
    const id = await createQuiz(db, 'u1', quiz(1));
    expect(await getQuiz(db, 'u2', id)).toBeNull();
  });

  it('update replaces questions in new order', async () => {
    const id = await createQuiz(db, 'u1', quiz(3));
    const next = { title: 'New', questions: [q('B'), q('A')] };
    expect(await updateQuiz(db, 'u1', id, next)).toBe(true);
    expect(await getQuiz(db, 'u1', id)).toEqual({ id, ...next });
  });

  it('update and delete by another owner return false and change nothing', async () => {
    const id = await createQuiz(db, 'u1', quiz(3));
    expect(await updateQuiz(db, 'u2', id, quiz(1, 'X'))).toBe(false);
    expect(await deleteQuiz(db, 'u2', id)).toBe(false);
    expect(await getQuiz(db, 'u1', id)).toEqual({ id, ...quiz(3) });
  });

  it('delete removes the quiz', async () => {
    const id = await createQuiz(db, 'u1', quiz(2));
    expect(await deleteQuiz(db, 'u1', id)).toBe(true);
    expect(await getQuiz(db, 'u1', id)).toBeNull();
  });

  it('lists own quizzes newest updatedAt first with counts', async () => {
    const a = await createQuiz(db, 'u1', quiz(1, 'A'));
    const b = await createQuiz(db, 'u1', quiz(2, 'B'));
    await createQuiz(db, 'u2', quiz(1, 'Other'));
    await updateQuiz(db, 'u1', a, quiz(3, 'A2'));
    // fixed timestamps: the order must not depend on how fast the statements ran
    await db.update(quizzes).set({ updatedAt: new Date('2026-01-02') }).where(eq(quizzes.id, a));
    await db.update(quizzes).set({ updatedAt: new Date('2026-01-01') }).where(eq(quizzes.id, b));
    const rows = await listQuizzes(db, 'u1');
    expect(rows.map((r) => [r.id, r.title, r.questionCount])).toEqual([
      [a, 'A2', 3],
      [b, 'B', 2],
    ]);
    expect(rows[0].updatedAt).toBeInstanceOf(Date);
  });
});
