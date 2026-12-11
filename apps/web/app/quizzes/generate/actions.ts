'use server';

import { reserveGeneration } from '@riuh/db';
import { generateRequestSchema, type GenerateRequest, type QuizInput } from '@riuh/shared';
import { aiConfig, fakeActive } from '@/lib/ai/config';
import { GenerateError, generateQuiz } from '@/lib/ai/generate';
import { getDb } from '@/lib/db';
import { requireUser } from '@/lib/session';

export type GenerateResult =
  | { ok: true; quiz: QuizInput; dropped: number }
  | { ok: false; error: string; field?: 'source' | 'count' | 'types' };

const UNAVAILABLE = 'AI generation is unavailable right now. Try again later.';
const PAGE_ERRORS: Record<string, string> = { too_little_text: 'That page has too little text to build a quiz from' };

const fromFormData = (fd: FormData): unknown => ({
  source: fd.get('kind') === 'url' ? { kind: 'url', url: String(fd.get('url') ?? '') } : { kind: 'topic', text: String(fd.get('topic') ?? '') },
  count: Number(fd.get('count')),
  types: fd.getAll('types'),
});

export async function generateQuizAction(input: FormData | GenerateRequest): Promise<GenerateResult> {
  const user = await requireUser(); // outside try: throws a Next redirect
  const cfg = aiConfig(process.env);
  if (!cfg.enabled) return { ok: false, error: UNAVAILABLE };

  const parsed = generateRequestSchema.safeParse(input instanceof FormData ? fromFormData(input) : input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path[0] === 'count' || issue.path[0] === 'types' ? issue.path[0] : 'source';
    return { ok: false, error: issue.message, field };
  }
  const req = parsed.data;

  try {
    // A page-fetch failure below still counts toward the limit (reserve happens before any outbound work).
    const reserved = await reserveGeneration(getDb(), user.id);
    if (!reserved.ok) return { ok: false, error: 'Daily AI limit reached (resets at 00:00 UTC)' };

    const model = fakeActive(process.env) ? (await import('@/lib/ai/fake-model')).fakeModel(req) : cfg.model;
    const { quiz, dropped } = await generateQuiz(req, { model, fallbackModels: cfg.fallbackModels });
    return { ok: true, quiz, dropped };
  } catch (e) {
    if (e instanceof GenerateError) {
      if (e.kind === 'page') return { ok: false, error: (e.pageReason && PAGE_ERRORS[e.pageReason]) || 'Could not read that page', field: 'source' };
      if (e.kind === 'unusable') return { ok: false, error: 'The AI could not produce usable questions. Try a different topic.' };
      return { ok: false, error: UNAVAILABLE };
    }
    console.error('generateQuizAction failed', e);
    return { ok: false, error: UNAVAILABLE };
  }
}
