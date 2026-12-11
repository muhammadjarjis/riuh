import { describe, expect, it } from 'vitest';
import { isValidNickname, sanitizeCode } from './play';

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
});
