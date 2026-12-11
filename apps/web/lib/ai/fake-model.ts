import type { GenerateRequest, ModelQuiz } from '@riuh/shared';
import { MockLanguageModelV4 } from 'ai/test';

const build = (type: GenerateRequest['types'][number], i: number): ModelQuiz['questions'][number] => {
  const base = { prompt: `Fake question ${i + 1}?`, options: null, correctIndex: null, answer: null, min: null, max: null, unit: null, lat: null, lng: null, fullRadiusKm: null, maxDistanceKm: null, items: null };
  switch (type) {
    case 'multiple_choice': return { ...base, type, options: ['A', 'B', 'C', 'D'], correctIndex: 0 };
    case 'number': return { ...base, type, answer: 10, min: 0, max: 20 };
    case 'map': return { ...base, type, lat: 48.8566, lng: 2.3522 };
    case 'order': return { ...base, type, items: ['First', 'Second', 'Third'] };
  }
};

/** Deterministic quiz for e2e; goes through the real generateQuiz path via the AI SDK mock model. */
export const fakeModel = (req: GenerateRequest) => {
  const topic = req.source.kind === 'topic' ? req.source.text : new URL(req.source.url).host;
  const quiz: ModelQuiz = {
    title: `Fake quiz about ${topic}`.slice(0, 80),
    questions: Array.from({ length: req.count }, (_, i) => build(req.types[i % req.types.length], i)),
  };
  return new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: 'text', text: JSON.stringify(quiz) }],
      finishReason: { unified: 'stop', raw: undefined },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    }),
  });
};
