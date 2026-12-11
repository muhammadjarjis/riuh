import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { cleanGeneratedQuiz, generateRequestSchema, modelQuizSchema, type ModelQuiz } from '../src/index';

const all = ['multiple_choice', 'number', 'map', 'order'] as const;
type MQ = ModelQuiz['questions'][number];
const blank = { options: null, correctIndex: null, answer: null, min: null, max: null, unit: null, lat: null, lng: null, fullRadiusKm: null, maxDistanceKm: null, items: null };
const mk = (o: Partial<MQ> & Pick<MQ, 'type' | 'prompt'>): MQ => ({ ...blank, ...o });
const mc = mk({ type: 'multiple_choice', prompt: ' Q? ', options: ['a', 'b'], correctIndex: 1 });
const num = mk({ type: 'number', prompt: 'N?', answer: 5, min: 1, max: 10, unit: 'km' });
const map = mk({ type: 'map', prompt: 'M?', lat: 48.85, lng: 2.35 });
const ord = mk({ type: 'order', prompt: 'O?', items: ['a', 'b', 'c'] });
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
      mk({ type: 'map', prompt: 'M?' }),
      { ...num, answer: 99 },
      { ...ord, items: ['a', 'A', 'b'] },
    ]);
    expect(r.dropped).toBe(3);
    expect(r.quiz?.questions).toHaveLength(1);
  });
  it('treats null optionals as missing', () => {
    const r = clean([{ ...map, fullRadiusKm: null, maxDistanceKm: null, options: null }]);
    expect(r.dropped).toBe(0);
    expect(r.quiz?.questions[0]).toMatchObject({ fullRadiusKm: 50, maxDistanceKm: 2000 });
  });
  it('caps title at 80 chars and re-trims', () => {
    const t = `${'a'.repeat(79)}  ${'b'.repeat(40)}`;
    expect(cleanGeneratedQuiz(quiz([mc], t), { count: 5, types: all }).quiz?.title).toBe('a'.repeat(79));
  });
  it('trims options; whitespace-only option drops the question', () => {
    expect(clean([{ ...mc, options: [' a ', 'b'] }]).quiz?.questions[0]).toMatchObject({ options: ['a', 'b'] });
    expect(clean([{ ...mc, options: ['  ', 'b'] }])).toEqual({ quiz: null, dropped: 1 });
  });
  it('modelQuizSchema requires every question property (strict structured output)', () => {
    const js = z.toJSONSchema(modelQuizSchema) as any;
    const item = js.properties.questions.items;
    expect([...item.required].sort()).toEqual(Object.keys(item.properties).sort());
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
    expect(clean([mk({ type: 'map', prompt: 'x' })])).toEqual({ quiz: null, dropped: 1 });
  });
});

describe('generateRequestSchema', () => {
  const ok = { source: { kind: 'topic', text: 'Space' }, count: 8, types: ['map'] };
  it('accepts valid', () => {
    expect(generateRequestSchema.safeParse(ok).success).toBe(true);
    expect(generateRequestSchema.safeParse({ ...ok, source: { kind: 'url', url: 'https://a.com/x' } }).success).toBe(true);
  });
  it('accepts uppercase scheme', () => {
    expect(generateRequestSchema.safeParse({ ...ok, source: { kind: 'url', url: 'HTTP://example.com' } }).success).toBe(true);
  });
  it.each([
    ['count 4', { ...ok, count: 4 }],
    ['count 16', { ...ok, count: 16 }],
    ['empty types', { ...ok, types: [] }],
    ['ftp url', { ...ok, source: { kind: 'url', url: 'ftp://a.com/x' } }],
    ['javascript url', { ...ok, source: { kind: 'url', url: 'javascript:alert(1)' } }],
    ['file url', { ...ok, source: { kind: 'url', url: 'file:///etc/passwd' } }],
    ['2001-char url', { ...ok, source: { kind: 'url', url: `https://a.com/${'x'.repeat(1990)}` } }],
    ['2-char topic', { ...ok, source: { kind: 'topic', text: 'ab' } }],
  ])('rejects %s', (_n, v) => {
    expect(generateRequestSchema.safeParse(v).success).toBe(false);
  });
});
