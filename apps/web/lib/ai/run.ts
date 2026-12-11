import { generateRequestSchema, type GenerateRequest, type QuizInput } from '@riuh/shared';
import { aiConfig } from './config';
import { GenerateError } from './generate';

export type GenerateResult =
  | { ok: true; quiz: QuizInput; dropped: number }
  | { ok: false; error: string; field?: 'source' | 'count' | 'types' };

export type RunDeps = {
  env: Record<string, string | undefined>;
  reserve: () => Promise<{ ok: true } | { ok: false; reason: 'user_limit' | 'global_limit' }>;
  generate: (req: GenerateRequest) => Promise<{ quiz: QuizInput; dropped: number }>;
  log: (msg: string, detail?: unknown) => void;
};

const UNAVAILABLE = 'AI generation is unavailable right now. Try again later.';
// Fixed host-facing text only; PageFetchError.message holds internals and is never shown.
const PAGE_ERROR = 'Could not read that page';
const TOO_LITTLE = 'That page has too little text to build a quiz from';

const fromFormData = (fd: FormData): unknown => ({
  source: fd.get('kind') === 'url' ? { kind: 'url', url: String(fd.get('url') ?? '') } : { kind: 'topic', text: String(fd.get('topic') ?? '') },
  count: Number(fd.get('count')),
  types: fd.getAll('types'),
});

/** Order: enabled -> validate -> reserve -> generate. The caller has already run requireUser. */
export const runGeneration = async (input: FormData | GenerateRequest, deps: RunDeps): Promise<GenerateResult> => {
  if (!aiConfig(deps.env).enabled) return { ok: false, error: UNAVAILABLE };

  const parsed = generateRequestSchema.safeParse(input instanceof FormData ? fromFormData(input) : input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const field = issue.path[0] === 'count' || issue.path[0] === 'types' ? issue.path[0] : 'source';
    return { ok: false, error: issue.message, field };
  }

  try {
    // Reserve happens before the page fetch, so a failed fetch still counts toward the limit (accepted).
    const reserved = await deps.reserve();
    if (!reserved.ok) return { ok: false, error: 'Daily AI limit reached (resets at 00:00 UTC)' };
    const { quiz, dropped } = await deps.generate(parsed.data);
    return { ok: true, quiz, dropped };
  } catch (e) {
    if (e instanceof GenerateError) {
      if (e.kind === 'page') return { ok: false, error: e.pageReason === 'too_little_text' ? TOO_LITTLE : PAGE_ERROR, field: 'source' };
      if (e.kind === 'unusable') return { ok: false, error: 'The AI could not produce usable questions. Try a different topic.' };
      return { ok: false, error: UNAVAILABLE };
    }
    const err = e as { name?: string; message?: string; statusCode?: number };
    deps.log('generation failed', { name: err?.name, message: err?.message, status: err?.statusCode });
    return { ok: false, error: UNAVAILABLE };
  }
};
