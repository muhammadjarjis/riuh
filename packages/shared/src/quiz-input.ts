import { z } from 'zod';
import type { Quiz } from './quiz';

export const TIME_LIMITS_MS = [10000, 20000, 30000, 45000, 60000] as const;

const multipleChoice = z
  .object({
    type: z.literal('multiple_choice'),
    prompt: z.string().min(1).max(200),
    options: z.array(z.string().min(1).max(80)).min(2).max(4),
    correctIndex: z.number().int().nonnegative(),
    timeLimitMs: z.literal(TIME_LIMITS_MS),
  })
  .refine((q) => q.correctIndex < q.options.length, { path: ['correctIndex'] });

export const quizInputSchema = z.object({
  title: z.string().trim().min(1).max(80),
  questions: z.array(multipleChoice).min(1).max(30),
});

export type QuizInput = Quiz;
