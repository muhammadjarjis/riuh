import { z } from 'zod';
import { questionSchema } from './quiz-input';
import type { QuizInput } from './quiz-input';

const QUESTION_TYPES = ['multiple_choice', 'number', 'map', 'order'] as const;

export const generateRequestSchema = z.object({
  source: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('topic'), text: z.string().trim().min(3).max(300) }),
    z.object({
      kind: z.literal('url'),
      url: z
        .url({ protocol: /^https?$/ })
        .max(2000),
    }),
  ]),
  count: z.number().int().min(5).max(15),
  types: z.array(z.enum(QUESTION_TYPES)).min(1),
});
export type GenerateRequest = z.infer<typeof generateRequestSchema>;

// Lenient on purpose: structured-output providers reject unions/refinements; cleanGeneratedQuiz does the real validation.
const opt = <T extends z.ZodType>(s: T) => s.nullable(); // required-but-nullable: strict providers need every property in `required`
export const modelQuizSchema = z.object({
  title: z.string().describe('Short quiz title'),
  questions: z.array(
    z.object({
      type: z.enum(QUESTION_TYPES),
      prompt: z.string().describe('The question text'),
      options: opt(z.array(z.string())).describe('multiple_choice: 2-4 answer options'),
      correctIndex: opt(z.number()).describe('multiple_choice: zero-based index of the correct option'),
      answer: opt(z.number()).describe('number: the correct value'),
      min: opt(z.number()).describe('number: lowest value of a range that contains the answer'),
      max: opt(z.number()).describe('number: highest value of a range that contains the answer'),
      unit: opt(z.string()).describe('number: optional unit, e.g. km'),
      lat: opt(z.number()).describe('map: latitude in decimal degrees'),
      lng: opt(z.number()).describe('map: longitude in decimal degrees'),
      fullRadiusKm: opt(z.number()).describe('map: radius in km for full points'),
      maxDistanceKm: opt(z.number()).describe('map: distance in km beyond which no points are given'),
      items: opt(z.array(z.string())).describe('order: 3-6 items in correct order'),
    }),
  ),
});
export type ModelQuiz = z.infer<typeof modelQuizSchema>;

/** Validates each model question with the shared per-type schema; drops invalid/disallowed ones, then trims to `count`. */
export const cleanGeneratedQuiz = (
  raw: ModelQuiz,
  { count, types }: { count: number; types: readonly GenerateRequest['types'][number][] },
): { quiz: QuizInput | null; dropped: number } => {
  const valid: QuizInput['questions'] = [];
  let dropped = 0;
  for (const q of raw.questions) {
    const parsed = types.includes(q.type)
      ? questionSchema.safeParse({
          ...Object.fromEntries(Object.entries(q).filter(([, v]) => v != null)),
          prompt: q.prompt.trim(),
          ...(q.options && { options: q.options.map((o) => o.trim()) }),
          timeLimitMs: 20000,
          ...(q.type === 'map' && {
            fullRadiusKm: q.fullRadiusKm ?? 50,
            maxDistanceKm: q.maxDistanceKm ?? 2000,
          }),
        })
      : null;
    if (parsed?.success) valid.push(parsed.data);
    else dropped++;
  }
  if (valid.length === 0) return { quiz: null, dropped };
  return { quiz: { title: raw.title.trim().slice(0, 80).trim(), questions: valid.slice(0, count) }, dropped };
};
