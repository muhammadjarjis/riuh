import { describe, expect, it } from 'vitest';
import { demoQuiz, quizInputSchema } from '../src/index';

const q = (over: object = {}) => ({
  type: 'multiple_choice',
  prompt: 'P?',
  options: ['a', 'b'],
  correctIndex: 0,
  timeLimitMs: 20000,
  ...over,
});
const quiz = (over: object = {}) => ({ title: 'T', questions: [q()], ...over });
const ok = (v: unknown) => quizInputSchema.safeParse(v).success;

describe('quizInputSchema', () => {
  it('accepts the demo quiz', () => expect(ok(demoQuiz)).toBe(true));
  it('trims the title', () =>
    expect(quizInputSchema.parse(quiz({ title: '  Hi ' })).title).toBe('Hi'));
  it('rejects 1 option', () => expect(ok(quiz({ questions: [q({ options: ['a'] })] }))).toBe(false));
  it('rejects 5 options', () =>
    expect(ok(quiz({ questions: [q({ options: ['a', 'b', 'c', 'd', 'e'] })] }))).toBe(false));
  it('rejects correctIndex outside options', () =>
    expect(ok(quiz({ questions: [q({ options: ['a', 'b', 'c', 'd'], correctIndex: 4 })] }))).toBe(false));
  it('rejects unknown time limit', () =>
    expect(ok(quiz({ questions: [q({ timeLimitMs: 15000 })] }))).toBe(false));
  it('rejects empty title after trim', () => expect(ok(quiz({ title: '   ' }))).toBe(false));
  it('rejects 31 questions', () =>
    expect(ok(quiz({ questions: Array.from({ length: 31 }, () => q()) }))).toBe(false));
  it('accepts 30 questions', () =>
    expect(ok(quiz({ questions: Array.from({ length: 30 }, () => q()) }))).toBe(true));
  it('rejects an 81-char option', () =>
    expect(ok(quiz({ questions: [q({ options: ['a', 'x'.repeat(81)] })] }))).toBe(false));
});
