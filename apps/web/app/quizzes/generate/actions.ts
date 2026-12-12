'use server';

import { reserveGeneration } from '@riuh/db';
import type { GenerateRequest } from '@riuh/shared';
import { aiConfig, fakeActive } from '@/lib/ai/config';
import { generateQuiz } from '@/lib/ai/generate';
import { runGeneration, type GenerateResult } from '@/lib/ai/run';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/session';

export async function generateQuizAction(input: FormData | GenerateRequest): Promise<GenerateResult> {
  const user = await requireUser(); // outside try: throws a Next redirect
  const cfg = aiConfig(process.env);
  return runGeneration(input, {
    env: process.env,
    reserve: () => reserveGeneration(getDb(), user.id),
    generate: async (req) => {
      const model = fakeActive(process.env) ? (await import('@/lib/ai/fake-model')).fakeModel(req) : cfg.model;
      return generateQuiz(req, { model, fallbackModels: cfg.fallbackModels });
    },
    log: (msg, detail) => console.error(msg, detail),
  });
}
