import { z } from 'zod';
import type { Quiz } from './quiz';

export const TIME_LIMITS_MS = [10000, 20000, 30000, 45000, 60000] as const;

const base = {
  prompt: z.string().min(1).max(200),
  timeLimitMs: z.literal(TIME_LIMITS_MS),
};
const finite = z.number().finite();

const multipleChoice = z
  .object({
    type: z.literal('multiple_choice'),
    ...base,
    options: z.array(z.string().min(1).max(80)).min(2).max(4),
    correctIndex: z.number().int().nonnegative(),
  })
  .refine((q) => q.correctIndex < q.options.length, { path: ['correctIndex'] });

const numberQ = z
  .object({
    type: z.literal('number'),
    ...base,
    answer: finite,
    min: finite,
    max: finite,
    unit: z.string().trim().max(12).optional().transform((u) => u || undefined),
  })
  .refine((q) => q.min < q.max, { path: ['max'] })
  .refine((q) => q.min <= q.answer && q.answer <= q.max, { path: ['answer'] });

const mapQ = z
  .object({
    type: z.literal('map'),
    ...base,
    lat: finite.min(-90).max(90),
    lng: finite.min(-180).max(180),
    fullRadiusKm: finite.positive(),
    maxDistanceKm: finite.max(20000),
  })
  .refine((q) => q.maxDistanceKm > q.fullRadiusKm, { path: ['maxDistanceKm'] });

const orderQ = z
  .object({
    type: z.literal('order'),
    ...base,
    items: z.array(z.string().trim().min(1).max(60)).min(3).max(6),
  })
  .refine((q) => new Set(q.items.map((i) => i.toLowerCase())).size === q.items.length, { path: ['items'] });

export const questionSchema = z.discriminatedUnion('type', [multipleChoice, numberQ, mapQ, orderQ]);

export const quizInputSchema = z.object({
  title: z.string().trim().min(1).max(80),
  questions: z.array(questionSchema).min(1).max(30),
});

export type QuizInput = Quiz;
