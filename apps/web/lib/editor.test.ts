import { describe, expect, it } from 'vitest';
import type { MultipleChoiceQuestion, Quiz } from '@riuh/shared';
import {
  addItem,
  addOption,
  addQuestion,
  editorErrors,
  moveItem,
  moveQuestion,
  newQuestion,
  patchQuestion,
  removeItem,
  removeOption,
  removeQuestion,
  setItem,
  setOption,
  switchType,
} from './editor';

const mc = (q: Quiz['questions'][number]) => q as MultipleChoiceQuestion;

const quiz = (): Quiz => ({
  title: 't',
  questions: [
    { type: 'multiple_choice', prompt: 'a', options: ['w', 'x', 'y'], correctIndex: 1, timeLimitMs: 20000 },
    { type: 'multiple_choice', prompt: 'b', options: ['p', 'q'], correctIndex: 0, timeLimitMs: 20000 },
  ],
});

describe('editor helpers', () => {
  it('new question defaults', () => {
    expect(newQuestion()).toMatchObject({ options: ['', '', '', ''], correctIndex: 0, timeLimitMs: 20000 });
  });
  it('removing an option before the correct one keeps the answer on the same text', () => {
    const q = mc(removeOption(quiz(), 0, 0).questions[0]);
    expect(q.options).toEqual(['x', 'y']);
    expect(q.options[q.correctIndex]).toBe('x');
  });
  it('removing the correct option falls back to 0', () => {
    expect(mc(removeOption(quiz(), 0, 1).questions[0]).correctIndex).toBe(0);
  });
  it('removing an option after the correct one leaves it', () => {
    expect(mc(removeOption(quiz(), 0, 2).questions[0]).correctIndex).toBe(1);
  });
  it('removeOption at 2 options is a no-op', () => {
    const s = quiz();
    expect(removeOption(s, 1, 0)).toBe(s);
  });
  it('addOption at 4 is a no-op, below 4 appends empty', () => {
    const s = addQuestion(quiz());
    expect(addOption(s, 2)).toBe(s);
    expect(mc(addOption(s, 0).questions[0]).options).toEqual(['w', 'x', 'y', '']);
  });
  it('setOption does not mutate', () => {
    const s = quiz();
    expect(mc(setOption(s, 0, 2, 'z').questions[0]).options[2]).toBe('z');
    expect(mc(s.questions[0]).options[2]).toBe('y');
  });
  it('moveQuestion swaps, edges are no-ops', () => {
    const s = quiz();
    expect(moveQuestion(s, 0, -1)).toBe(s);
    expect(moveQuestion(s, 1, 1)).toBe(s);
    expect(moveQuestion(s, 0, 1).questions.map((q) => q.prompt)).toEqual(['b', 'a']);
  });
  it('removeQuestion keeps at least one', () => {
    const s = removeQuestion(quiz(), 0);
    expect(s.questions.map((q) => q.prompt)).toEqual(['b']);
    expect(removeQuestion(s, 0)).toBe(s);
  });
  it('switchType keeps prompt and time limit and resets the rest to the type defaults', () => {
    const s = { ...quiz(), questions: [{ ...quiz().questions[0], prompt: 'keep', timeLimitMs: 45000 }] } as Quiz;
    expect(switchType(s, 0, 'number').questions[0]).toEqual({ type: 'number', prompt: 'keep', timeLimitMs: 45000, answer: 0, min: 0, max: 100 });
    expect(switchType(s, 0, 'map').questions[0]).toEqual({ type: 'map', prompt: 'keep', timeLimitMs: 45000, lat: -6.2, lng: 106.8, fullRadiusKm: 50, maxDistanceKm: 2000 });
    expect(switchType(s, 0, 'order').questions[0]).toEqual({ type: 'order', prompt: 'keep', timeLimitMs: 45000, items: ['', '', ''] });
    const back = switchType(switchType(s, 0, 'order'), 0, 'multiple_choice').questions[0];
    expect(back).toMatchObject({ type: 'multiple_choice', prompt: 'keep', options: ['', '', '', ''], correctIndex: 0 });
  });
  it('switchType to the same type is a no-op', () => {
    const s = quiz();
    expect(switchType(s, 0, 'multiple_choice')).toBe(s);
  });
  it('patchQuestion merges fields without mutating', () => {
    const s = switchType(quiz(), 0, 'number');
    const next = patchQuestion(s, 0, { max: 9 });
    expect(next.questions[0]).toMatchObject({ min: 0, max: 9 });
    expect(s.questions[0]).toMatchObject({ max: 100 });
  });
  it('order items stay within 3-6', () => {
    let s = switchType(quiz(), 0, 'order');
    expect(removeItem(s, 0, 0)).toBe(s);
    for (let i = 0; i < 3; i++) s = addItem(s, 0);
    expect((s.questions[0] as { items: string[] }).items).toHaveLength(6);
    expect(addItem(s, 0)).toBe(s);
    expect((removeItem(setItem(s, 0, 1, 'x'), 0, 1).questions[0] as { items: string[] }).items).toHaveLength(5);
  });
  it('moveItem swaps neighbours, edges are no-ops', () => {
    const s = setItem(setItem(switchType(quiz(), 0, 'order'), 0, 0, 'a'), 0, 1, 'b');
    expect(moveItem(s, 0, 0, -1)).toBe(s);
    expect((moveItem(s, 0, 0, 1).questions[0] as { items: string[] }).items).toEqual(['b', 'a', '']);
    expect(moveItem(s, 0, 2, 1)).toBe(s);
  });
  it('editorErrors gives each per-type field its own message and keeps the rest', () => {
    const out = editorErrors({
      'questions.0.max': 'Invalid input',
      'questions.1.answer': 'Invalid input',
      'questions.2.maxDistanceKm': 'Invalid input',
      'questions.3.items': 'Invalid input',
      'questions.3.items.1': 'Too small',
      'questions.0.prompt': 'Too small: expected string to have >=1 characters',
      title: 'x',
    });
    expect(out['questions.0.max']).toMatch(/greater than the minimum/);
    expect(out['questions.1.answer']).toMatch(/between/);
    expect(out['questions.2.maxDistanceKm']).toMatch(/larger than the full-points radius/);
    expect(out['questions.3.items']).toMatch(/3 to 6 different/);
    expect(out['questions.3.items.1']).toMatch(/1 to 60/);
    expect(out['questions.0.prompt']).toBe('Too small: expected string to have >=1 characters');
    expect(out.title).toBe('x');
  });
});
