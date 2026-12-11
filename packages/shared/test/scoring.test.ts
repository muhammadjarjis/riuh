import { describe, expect, it } from 'vitest';
import { rankPlayers, scoreMultipleChoice } from '../src/index';

describe('scoreMultipleChoice', () => {
  it('gives 1000 at 0 ms', () => expect(scoreMultipleChoice(true, 0, 20000)).toBe(1000));
  it('gives 500 at the time limit', () => expect(scoreMultipleChoice(true, 20000, 20000)).toBe(500));
  it('falls linearly', () => expect(scoreMultipleChoice(true, 10000, 20000)).toBe(750));
  it('clamps grace-period answers to 500', () => expect(scoreMultipleChoice(true, 20400, 20000)).toBe(500));
  it('gives 0 when wrong', () => expect(scoreMultipleChoice(false, 1000, 20000)).toBe(0));
});

describe('rankPlayers', () => {
  it('orders by score then answer time; ties share rank', () => {
    const ranked = rankPlayers([
      { id: 'a', score: 900, totalAnswerMs: 5000 },
      { id: 'b', score: 900, totalAnswerMs: 3000 },
      { id: 'c', score: 100, totalAnswerMs: 1 },
    ]);
    expect(ranked.map((p) => p.id)).toEqual(['b', 'a', 'c']);
    expect(ranked.map((p) => p.rank)).toEqual([1, 1, 3]);
  });
});
