import { describe, expect, it } from 'vitest';
import { canAnswer, isValidNickname, sanitizeCode } from './play';

describe('play helpers', () => {
  it('uppercases and strips ambiguous or invalid characters', () => {
    expect(sanitizeCode('ab0o1i-c2')).toBe('ABC2');
  });
  it('caps at 6 characters', () => {
    expect(sanitizeCode('abcdefghjk')).toBe('ABCDEF');
  });
  it('validates nicknames after trim', () => {
    expect(isValidNickname('   ')).toBe(false);
    expect(isValidNickname(' Ana ')).toBe(true);
    expect(isValidNickname('x'.repeat(21))).toBe(false);
  });
  it('allows answering only when open, synced, timed and unanswered', () => {
    expect(canAnswer('open', true, 500, null)).toBe(true);
    expect(canAnswer('reconnecting', true, 500, null)).toBe(false);
    expect(canAnswer('open', false, 500, null)).toBe(false);
    expect(canAnswer('open', true, 0, null)).toBe(false);
    expect(canAnswer('open', true, 500, 2)).toBe(false);
  });
});
