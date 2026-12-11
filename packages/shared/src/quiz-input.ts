import { z } from 'zod';
import type { Quiz } from './quiz';

const multipleChoice = z
  .object({
    type: z.literal('multiple_choice'),
    prompt: z.string().min(1).max(200),
    options: z.array(z.string().min(1).max(80)).min(2).max(4),
    correctIndex: z.number().int().nonnegative(),
    timeLimitMs: z.union([
      z.literal(10000),
      z.literal(20000),
      z.literal(30000),
      z.literal(45000),
      z.literal(60000),
    ]),
  })
  .refine((q) => q.correctIndex < q.options.length, { path: ['correctIndex'] });

export const quizInputSchema = z.object({
  title: z.string().trim().min(1).max(80),
  questions: z.array(multipleChoice).min(1).max(30),
});

export type QuizInput = Quiz;
