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

const num = (o: object = {}) => ({ type: 'number', prompt: 'P?', answer: 38, min: 20, max: 50, timeLimitMs: 20000, ...o });
const map = (o: object = {}) => ({
  type: 'map', prompt: 'P?', lat: -7.6, lng: 110.2, fullRadiusKm: 25, maxDistanceKm: 1000, timeLimitMs: 20000, ...o,
});
const ord = (o: object = {}) => ({ type: 'order', prompt: 'P?', items: ['a', 'b', 'c'], timeLimitMs: 20000, ...o });
const one = (x: object) => ok(quiz({ questions: [x] }));

describe('new question types', () => {
  it('accepts valid number, map, order', () => {
    expect(one(num({ unit: 'km' }))).toBe(true);
    expect(one(map())).toBe(true);
    expect(one(ord())).toBe(true);
    expect(one(ord({ items: ['a', 'b', 'c', 'd', 'e', 'f'] }))).toBe(true);
  });
  it('rejects bad number', () => {
    expect(one(num({ min: 50, max: 50 }))).toBe(false);
    expect(one(num({ min: 60, max: 50 }))).toBe(false);
    expect(one(num({ answer: 51 }))).toBe(false);
    expect(one(num({ answer: 19 }))).toBe(false);
    expect(one(num({ unit: 'x'.repeat(13) }))).toBe(false);
  });
  it('rejects bad map', () => {
    expect(one(map({ maxDistanceKm: 25 }))).toBe(false);
    expect(one(map({ maxDistanceKm: 20001 }))).toBe(false);
    expect(one(map({ fullRadiusKm: 0 }))).toBe(false);
    expect(one(map({ lat: 91 }))).toBe(false);
    expect(one(map({ lng: 181 }))).toBe(false);
  });
  it('rejects bad order', () => {
    expect(one(ord({ items: ['a', 'b'] }))).toBe(false);
    expect(one(ord({ items: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }))).toBe(false);
    expect(one(ord({ items: ['a', 'b', 'a'] }))).toBe(false);
    expect(one(ord({ items: ['a', 'b', ' A '] }))).toBe(false);
  });
});

describe('error paths', () => {
  const paths = (x: object) => {
    const r = quizInputSchema.safeParse(quiz({ questions: [x] }));
    return r.success ? [] : r.error.issues.map((i) => i.path.join('.'));
  };
  it('points at the number fields', () => {
    expect(paths(num({ min: 50, max: 50 }))).toContain('questions.0.max');
    expect(paths(num({ answer: 99 }))).toContain('questions.0.answer');
  });
  it('trims unit and treats whitespace-only as absent', () => {
    const unit = (u: string) => {
      const r = quizInputSchema.safeParse(quiz({ questions: [num({ unit: u })] }));
      return r.success ? (r.data.questions[0] as { unit?: string }).unit : 'invalid';
    };
    expect(unit('  km ')).toBe('km');
    expect(unit('   ')).toBeUndefined();
  });
  it('points at map and order fields', () => {
    expect(paths(map({ maxDistanceKm: 10 }))).toContain('questions.0.maxDistanceKm');
    expect(paths(ord({ items: ['a', 'A', 'b'] }))).toContain('questions.0.items');
  });
});
