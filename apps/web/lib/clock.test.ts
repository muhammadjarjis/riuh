import { describe, expect, it } from 'vitest';
import { computeOffset, remainingMs } from './clock';

describe('clock', () => {
  it('computes offset from the round-trip midpoint', () => {
    expect(computeOffset(1000, 61000, 1200)).toBe(59900);
  });
  it('counts down correctly with a client clock 60s behind', () => {
    expect(remainingMs(100000, 40000, 59900)).toBe(100);
  });
  it('never goes negative', () => {
    expect(remainingMs(100, 40000, 59900)).toBe(0);
  });
});
