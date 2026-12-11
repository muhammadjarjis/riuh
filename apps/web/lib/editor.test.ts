import { describe, expect, it } from 'vitest';
import type { MultipleChoiceQuestion, Quiz } from '@riuh/shared';
import { addOption, addQuestion, moveQuestion, newQuestion, removeOption, removeQuestion, setOption } from './editor';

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
});
