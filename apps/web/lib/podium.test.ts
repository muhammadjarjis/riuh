import { describe, expect, it } from 'vitest';
import { podiumSlots } from './podium';

describe('podiumSlots', () => {
  it('fills slots by position when rank 1 is tied', () => {
    const ranking = [
      { id: 'a', rank: 1 },
      { id: 'b', rank: 1 },
      { id: 'c', rank: 3 },
      { id: 'd', rank: 4 },
    ];
    expect(podiumSlots(ranking).map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });
  it('handles fewer than three players', () => {
    expect(podiumSlots([{ id: 'a', rank: 1 }])).toHaveLength(1);
  });
});
