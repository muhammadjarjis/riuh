import { describe, expect, it } from 'vitest';
import { canAnswer, isValidNickname, normalizeLng, numberStep, roundToStep, sanitizeCode } from './play';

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
  });
  it('locks once any answer kind is sent or confirmed', () => {
    expect(canAnswer('open', true, 500, { kind: 'choice', index: 2 })).toBe(false);
    expect(canAnswer('open', true, 500, { kind: 'number', value: 3 })).toBe(false);
    expect(canAnswer('open', true, 500, { kind: 'pin', lat: 0, lng: 0 })).toBe(false);
    expect(canAnswer('open', true, 500, { kind: 'order', order: [1, 0, 2] })).toBe(false);
  });
  it('picks a short slider step', () => {
    expect(numberStep(20, 50)).toBe(0.01);
    expect(numberStep(0, 1000)).toBe(1);
    expect(numberStep(-5000, 5000)).toBe(10);
  });
  it('rounds to the step precision', () => {
    expect(roundToStep(0.1 + 0.2, 0.01)).toBe(0.3);
    expect(roundToStep(34.6, 1)).toBe(35);
  });
  it('normalizes longitude to -180..180', () => {
    expect(normalizeLng(190)).toBe(-170);
    expect(normalizeLng(-190)).toBe(170);
    expect(normalizeLng(115)).toBe(115);
    expect(normalizeLng(540)).toBe(-180);
  });
});
