import { describe, expect, it } from 'vitest';
import { cleanGeneratedQuiz, generateRequestSchema, type ModelQuiz } from '../src/index';

const all = ['multiple_choice', 'number', 'map', 'order'] as const;
const mc = { type: 'multiple_choice', prompt: ' Q? ', options: ['a', 'b'], correctIndex: 1 } satisfies ModelQuiz['questions'][number];
const num = { type: 'number', prompt: 'N?', answer: 5, min: 1, max: 10, unit: 'km' } satisfies ModelQuiz['questions'][number];
const map = { type: 'map', prompt: 'M?', lat: 48.85, lng: 2.35 } satisfies ModelQuiz['questions'][number];
const ord = { type: 'order', prompt: 'O?', items: ['a', 'b', 'c'] } satisfies ModelQuiz['questions'][number];
const quiz = (questions: ModelQuiz['questions'], title = ' T '): ModelQuiz => ({ title, questions });
const clean = (qs: ModelQuiz['questions'], count = 10, types: readonly (typeof all)[number][] = all) =>
  cleanGeneratedQuiz(quiz(qs), { count, types });

describe('cleanGeneratedQuiz', () => {
  it('keeps valid mixed output, fills timeLimitMs, trims text', () => {
    const { quiz: z, dropped } = clean([mc, num, map, ord]);
    expect(dropped).toBe(0);
    expect(z?.title).toBe('T');
    expect(z?.questions).toHaveLength(4);
    expect(z?.questions.every((q) => q.timeLimitMs === 20000)).toBe(true);
    expect(z?.questions[0].prompt).toBe('Q?');
  });
  it('applies map radius defaults', () => {
    expect(clean([map]).quiz?.questions[0]).toMatchObject({ fullRadiusKm: 50, maxDistanceKm: 2000 });
  });
  it('drops map without coordinates, number out of range, order duplicates', () => {
    const r = clean([
      mc,
      { type: 'map', prompt: 'M?' },
      { ...num, answer: 99 },
      { ...ord, items: ['a', 'A', 'b'] },
    ]);
    expect(r.dropped).toBe(3);
    expect(r.quiz?.questions).toHaveLength(1);
  });
  it('treats null optionals as missing', () => {
    expect(clean([{ ...map, fullRadiusKm: null, options: null }]).dropped).toBe(0);
  });
  it('drops types not allowed', () => {
    const r = clean([mc, num], 10, ['number']);
    expect(r.dropped).toBe(1);
    expect(r.quiz?.questions[0].type).toBe('number');
  });
  it('trims extras to count without counting them dropped', () => {
    const r = clean(Array.from({ length: 20 }, () => mc), 8);
    expect(r.quiz?.questions).toHaveLength(8);
    expect(r.dropped).toBe(0);
  });
  it('returns null quiz when nothing valid', () => {
    expect(clean([{ type: 'map', prompt: 'x' }])).toEqual({ quiz: null, dropped: 1 });
  });
});

describe('generateRequestSchema', () => {
  const ok = { source: { kind: 'topic', text: 'Space' }, count: 8, types: ['map'] };
  it('accepts valid', () => {
    expect(generateRequestSchema.safeParse(ok).success).toBe(true);
    expect(generateRequestSchema.safeParse({ ...ok, source: { kind: 'url', url: 'https://a.com/x' } }).success).toBe(true);
  });
  it.each([
    ['count 4', { ...ok, count: 4 }],
    ['count 16', { ...ok, count: 16 }],
    ['empty types', { ...ok, types: [] }],
    ['ftp url', { ...ok, source: { kind: 'url', url: 'ftp://a.com/x' } }],
    ['2-char topic', { ...ok, source: { kind: 'topic', text: 'ab' } }],
  ])('rejects %s', (_n, v) => {
    expect(generateRequestSchema.safeParse(v).success).toBe(false);
  });
});
