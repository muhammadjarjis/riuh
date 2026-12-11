import type { MultipleChoiceQuestion, Quiz } from '@riuh/shared';

const MAX_OPTIONS = 4;
const MIN_OPTIONS = 2;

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
