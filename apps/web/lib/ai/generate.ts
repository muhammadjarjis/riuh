import { generateText, NoObjectGeneratedError, Output, type LanguageModel } from 'ai';
import { cleanGeneratedQuiz, modelQuizSchema, type GenerateRequest, type QuizInput } from '@riuh/shared';
import { fetchPageText, PageFetchError, type PageFetchReason } from './fetch-page';
import { buildPrompt } from './prompt';

export type GenerateErrorKind = 'unavailable' | 'page' | 'unusable';
export class GenerateError extends Error {
  constructor(public kind: GenerateErrorKind, public pageReason?: PageFetchReason, detail?: string) {
    super(detail ? `${kind}: ${detail}` : kind);
  }
}

export type GenerateDeps = {
  model: LanguageModel | string;
  fallbackModels?: string[];
  fetchPage?: typeof fetchPageText;
};

// AI SDK and gateway errors both carry statusCode; RetryError wraps the real one in lastError.
const statusOf = (e: unknown): number | undefined => {
  const err = e as { statusCode?: unknown; lastError?: unknown } | null;
  if (typeof err?.statusCode === 'number') return err.statusCode;
  return err?.lastError ? statusOf(err.lastError) : undefined;
};

const modelId = (m: GenerateDeps['model']) => (typeof m === 'string' ? m : m.modelId);

export const generateQuiz = async (
  req: GenerateRequest,
  deps: GenerateDeps,
): Promise<{ quiz: QuizInput; dropped: number }> => {
  const { source } = req;
  let pageText: string | undefined;
  let fallbackTitle: string;
  if (source.kind === 'url') {
    try {
      const page = await (deps.fetchPage ?? fetchPageText)(source.url);
      pageText = page.text;
      fallbackTitle = page.host;
    } catch (e) {
      if (e instanceof PageFetchError) {
        console.error('page fetch failed', e.message); // details stay server-side
        throw new GenerateError('page', e.reason);
      }
      throw e;
    }
  } else fallbackTitle = source.text;

  const { system, prompt } = buildPrompt(req, pageText);
  let best: { quiz: QuizInput; dropped: number } | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { output } = await generateText({
        model: deps.model,
        system,
        prompt,
        output: Output.object({ schema: modelQuizSchema }),
        timeout: 60_000, // a timeout throws a non-NoObject error, so it lands in the 'unavailable' path
        maxRetries: 0, // we own the single retry; SDK retries would re-hit 402/429 and burn quota
        ...(deps.fallbackModels?.length && { providerOptions: { gateway: { models: deps.fallbackModels } } }),
      });
      const { quiz, dropped } = cleanGeneratedQuiz(output, req);
      if (quiz) {
        if (!quiz.title) quiz.title = `Quiz about ${fallbackTitle}`.slice(0, 80).trim();
        if (!best || quiz.questions.length > best.quiz.questions.length || (quiz.questions.length === best.quiz.questions.length && dropped < best.dropped)) best = { quiz, dropped };
      }
      if (quiz && dropped <= output.questions.length / 2) break; // else retry once
    } catch (e) {
      if (NoObjectGeneratedError.isInstance(e)) continue; // schema/parse failure: retry once
      console.error('AI call failed', { status: statusOf(e), model: modelId(deps.model) });
      if (best) break; // a retry failed but the first attempt left a usable partial quiz
      throw new GenerateError('unavailable');
    }
  }
  if (!best) throw new GenerateError('unusable');
  return best;
};
