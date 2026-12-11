import { describe, expect, it } from 'vitest';
import { buildReveal, type Question } from '../src/index';

const t = 20000;

describe('buildReveal', () => {
  it('multiple choice counts, ignoring wrong kinds and out-of-range', () => {
    const q: Question = { type: 'multiple_choice', prompt: 'p', options: ['a', 'b', 'c'], correctIndex: 1, timeLimitMs: t };
    expect(
      buildReveal(q, [{ kind: 'choice', index: 1 }, { kind: 'choice', index: 1 }, { kind: 'choice', index: 2 }, { kind: 'number', value: 1 }, { kind: 'choice', index: 9 }]),
    ).toEqual({ kind: 'choice', correctIndex: 1, counts: [0, 2, 1] });
  });

  it('number guesses', () => {
    const q: Question = { type: 'number', prompt: 'p', answer: 5, min: 0, max: 10, timeLimitMs: t };
    expect(buildReveal(q, [{ kind: 'number', value: 3 }, { kind: 'number', value: 7 }, { kind: 'pin', lat: 0, lng: 0 }])).toEqual({
      kind: 'number',
      answer: 5,
      guesses: [3, 7],
    });
  });

  it('map pins', () => {
    const q: Question = { type: 'map', prompt: 'p', lat: 1, lng: 2, fullRadiusKm: 50, maxDistanceKm: 2000, timeLimitMs: t };
    expect(buildReveal(q, [{ kind: 'pin', lat: 3, lng: 4 }])).toEqual({
      kind: 'pin',
      lat: 1,
      lng: 2,
      fullRadiusKm: 50,
      maxDistanceKm: 2000,
      pins: [{ lat: 3, lng: 4 }],
    });
  });

  it('order correctAtPosition counts per position', () => {
    const q: Question = { type: 'order', prompt: 'p', items: ['a', 'b', 'c'], timeLimitMs: t };
    expect(
      buildReveal(q, [{ kind: 'order', order: [0, 1, 2] }, { kind: 'order', order: [0, 2, 1] }, { kind: 'order', order: [2, 1, 0] }]),
    ).toEqual({ kind: 'order', items: ['a', 'b', 'c'], correctAtPosition: [2, 2, 1] });
  });
});
