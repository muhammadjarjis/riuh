import type { MultipleChoiceQuestion, Question, Quiz } from '@riuh/shared';

const MAX_OPTIONS = 4;
const MIN_OPTIONS = 2;
const MIN_ITEMS = 3;
const MAX_ITEMS = 6;

/** Per-type starting values; `prompt` and `timeLimitMs` are carried over by switchType. */
const DEFAULTS: { [T in Question['type']]: Omit<Extract<Question, { type: T }>, 'prompt' | 'timeLimitMs'> } = {
  multiple_choice: { type: 'multiple_choice', options: ['', '', '', ''], correctIndex: 0 },
  number: { type: 'number', answer: 0, min: 0, max: 100 },
  map: { type: 'map', lat: -6.2, lng: 106.8, fullRadiusKm: 50, maxDistanceKm: 2000 },
  order: { type: 'order', items: ['', '', ''] },
};

export const switchType = (s: Quiz, qi: number, type: Question['type']): Quiz => {
  const q = s.questions[qi];
  if (!q || q.type === type) return s;
  const next = { ...structuredClone(DEFAULTS[type]), prompt: q.prompt, timeLimitMs: q.timeLimitMs } as Question;
  return { ...s, questions: s.questions.map((x, i) => (i === qi ? next : x)) };
};

/** Merge fields into question `qi` (the caller knows its type). */
export const patchQuestion = (s: Quiz, qi: number, fields: Record<string, unknown>): Quiz => ({
  ...s,
  questions: s.questions.map((q, i) => (i === qi ? ({ ...q, ...fields } as Question) : q)),
});

const items = (s: Quiz, qi: number): string[] | null => {
  const q = s.questions[qi];
  return q?.type === 'order' ? q.items : null;
};

export const setItem = (s: Quiz, qi: number, ii: number, text: string): Quiz => {
  const list = items(s, qi);
  return list ? patchQuestion(s, qi, { items: list.map((x, i) => (i === ii ? text : x)) }) : s;
};

export const addItem = (s: Quiz, qi: number): Quiz => {
  const list = items(s, qi);
  return !list || list.length >= MAX_ITEMS ? s : patchQuestion(s, qi, { items: [...list, ''] });
};

export const removeItem = (s: Quiz, qi: number, ii: number): Quiz => {
  const list = items(s, qi);
  return !list || list.length <= MIN_ITEMS ? s : patchQuestion(s, qi, { items: list.filter((_, i) => i !== ii) });
};

export const moveItem = (s: Quiz, qi: number, ii: number, dir: -1 | 1): Quiz => {
  const list = items(s, qi);
  const to = ii + dir;
  if (!list || to < 0 || to >= list.length) return s;
  const next = [...list];
  [next[ii], next[to]] = [next[to]!, next[ii]!];
  return patchQuestion(s, qi, { items: next });
};

const FIELD_MESSAGES: Record<string, string> = {
  max: 'Maximum must be greater than the minimum.',
  answer: 'The answer must be between the minimum and the maximum.',
  maxDistanceKm: 'The no-points distance must be larger than the full-points radius, and at most 20000 km.',
  fullRadiusKm: 'The full-points radius must be more than 0 km.',
  lat: 'Latitude must be between -90 and 90.',
  lng: 'Longitude must be between -180 and 180.',
  min: 'Enter a number for the minimum.',
};

/** Friendly text for the action's raw zod messages on the number, map and order fields; other keys pass through. */
export const editorErrors = (raw: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(raw).map(([path, msg]) => {
      const parts = path.split('.');
      if (parts[0] !== 'questions') return [path, msg];
      const [, , field, idx] = parts;
      if (field === 'items') return [path, idx === undefined ? 'Add 3 to 6 different items.' : 'Each item needs 1 to 60 characters.'];
      if (idx === undefined && field && field in FIELD_MESSAGES) return [path, /expected number/.test(msg) ? 'Enter a number.' : FIELD_MESSAGES[field]!];
      return [path, msg];
    }),
  );

export const newQuestion = (): MultipleChoiceQuestion => ({
  type: 'multiple_choice',
  prompt: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  timeLimitMs: 20000,
});

export const newQuiz = (): Quiz => ({ title: '', questions: [newQuestion()] });

const patch = (s: Quiz, qi: number, f: (q: MultipleChoiceQuestion) => MultipleChoiceQuestion): Quiz => ({
  ...s,
  questions: s.questions.map((q, i) => (i === qi && q.type === 'multiple_choice' ? f(q) : q)),
});

export const addQuestion = (s: Quiz): Quiz => ({ ...s, questions: [...s.questions, newQuestion()] });

// Keeps one question: an empty quiz cannot be saved anyway.
export const removeQuestion = (s: Quiz, qi: number): Quiz =>
  s.questions.length <= 1 ? s : { ...s, questions: s.questions.filter((_, i) => i !== qi) };

export const moveQuestion = (s: Quiz, qi: number, dir: -1 | 1): Quiz => {
  const to = qi + dir;
  if (to < 0 || to >= s.questions.length) return s;
  const questions = [...s.questions];
  [questions[qi], questions[to]] = [questions[to], questions[qi]];
  return { ...s, questions };
};

export const setOption = (s: Quiz, qi: number, oi: number, text: string): Quiz =>
  patch(s, qi, (q) => ({ ...q, options: q.options.map((o, i) => (i === oi ? text : o)) }));

const optionCount = (s: Quiz, qi: number): number => {
  const q = s.questions[qi];
  return q.type === 'multiple_choice' ? q.options.length : 0;
};

export const addOption = (s: Quiz, qi: number): Quiz =>
  optionCount(s, qi) >= MAX_OPTIONS ? s : patch(s, qi, (q) => ({ ...q, options: [...q.options, ''] }));

export const removeOption = (s: Quiz, qi: number, oi: number): Quiz => {
  if (optionCount(s, qi) <= MIN_OPTIONS) return s;
  return patch(s, qi, (q) => ({
    ...q,
    options: q.options.filter((_, i) => i !== oi),
    correctIndex: q.correctIndex === oi ? 0 : q.correctIndex > oi ? q.correctIndex - 1 : q.correctIndex,
  }));
};
