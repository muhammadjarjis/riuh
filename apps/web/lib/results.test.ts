import { describe, expect, it } from 'vitest';
import { barPercents } from './results';

describe('barPercents', () => {
  it('scales to the max count', () => {
    expect(barPercents([1, 2, 4, 0])).toEqual([25, 50, 100, 0]);
  });
  it('is all zeros when nobody answered', () => {
    expect(barPercents([0, 0, 0])).toEqual([0, 0, 0]);
    expect(barPercents([])).toEqual([]);
  });
});
