import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import type { Quiz, QuizInput } from '@riuh/shared';
import type { Db } from './client';
import { questions, quizzes } from './schema';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

const questionRows = (quizId: string, input: QuizInput) =>
  input.questions.map((q, position) => {
    // shortcut: only multiple choice persists until Task 3 maps the other types
    if (q.type !== 'multiple_choice') throw new Error(`Saving ${q.type} questions is not supported yet`);
    return {
      quizId,
      position,
      type: q.type,
      prompt: q.prompt,
      payload: { options: q.options, correctIndex: q.correctIndex },
      timeLimitMs: q.timeLimitMs,
    };
  });

const ownedBy = (ownerId: string, quizId: string) =>
  and(eq(quizzes.id, quizId), eq(quizzes.ownerId, ownerId));

export const listQuizzes = (db: Db, ownerId: string) =>
  db
    .select({
      id: quizzes.id,
      title: quizzes.title,
      questionCount: count(questions.id),
      updatedAt: quizzes.updatedAt,
    })
    .from(quizzes)
    .leftJoin(questions, eq(questions.quizId, quizzes.id))
    .where(eq(quizzes.ownerId, ownerId))
    .groupBy(quizzes.id)
    .orderBy(desc(quizzes.updatedAt), desc(quizzes.createdAt));

export const getQuiz = async (
  db: Db,
  ownerId: string,
  quizId: string,
): Promise<(Quiz & { id: string }) | null> => {
  const [quiz] = await db.select().from(quizzes).where(ownedBy(ownerId, quizId));
  if (!quiz) return null;
  const rows = await db
    .select()
    .from(questions)
    .where(eq(questions.quizId, quizId))
    .orderBy(asc(questions.position));
  return {
    id: quiz.id,
    title: quiz.title,
    questions: rows.map((r) => ({
      type: 'multiple_choice' as const,
      prompt: r.prompt,
      options: r.payload.options,
      correctIndex: r.payload.correctIndex,
      timeLimitMs: r.timeLimitMs,
    })),
  };
};

export const createQuiz = (db: Db, ownerId: string, input: QuizInput): Promise<string> =>
  db.transaction(async (tx: Tx) => {
    const [{ id }] = await tx
      .insert(quizzes)
      .values({ ownerId, title: input.title })
      .returning({ id: quizzes.id });
    await tx.insert(questions).values(questionRows(id, input));
    return id;
  });

export const updateQuiz = (db: Db, ownerId: string, quizId: string, input: QuizInput): Promise<boolean> =>
  db.transaction(async (tx: Tx) => {
    const updated = await tx
      .update(quizzes)
      .set({ title: input.title, updatedAt: sql`now()` })
      .where(ownedBy(ownerId, quizId))
      .returning({ id: quizzes.id });
    if (updated.length === 0) return false;
    await tx.delete(questions).where(eq(questions.quizId, quizId));
    await tx.insert(questions).values(questionRows(quizId, input));
    return true;
  });

export const deleteQuiz = async (db: Db, ownerId: string, quizId: string): Promise<boolean> =>
  (await db.delete(quizzes).where(ownedBy(ownerId, quizId)).returning({ id: quizzes.id })).length > 0;
