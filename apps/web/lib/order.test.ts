import { describe, expect, it } from 'vitest';
import { identityOrder, moveItem } from './order';

describe('order helpers', () => {
  it('builds the displayed order', () => {
    expect(identityOrder(3)).toEqual([0, 1, 2]);
  });
  it('moves an item up and down', () => {
    expect(moveItem([0, 1, 2], 2, -1)).toEqual([0, 2, 1]);
    expect(moveItem([0, 1, 2], 0, 1)).toEqual([1, 0, 2]);
  });
  it('ignores moves past the ends and does not mutate', () => {
    const o = [0, 1, 2];
    expect(moveItem(o, 0, -1)).toBe(o);
    expect(moveItem(o, 2, 1)).toBe(o);
    expect(o).toEqual([0, 1, 2]);
  });
});
