import { describe, expect, it } from 'vitest';
import { haversineKm, rankPlayers, scoreMap, scoreMultipleChoice, scoreNumber, scoreOrder } from '../src/index';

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

describe('scoreNumber', () => {
  const q = { answer: 1000, min: 0, max: 5000 };
  it('exact hit', () => expect(scoreNumber(q, 1000)).toBe(1000));
  it('1% off', () => expect(scoreNumber(q, 1010)).toBe(1000));
  it('25.5% off', () => expect(scoreNumber(q, 1255)).toBe(500));
  it('50% off', () => expect(scoreNumber(q, 1500)).toBe(0));
  it('exact boundaries and rounding between', () => {
    const e = { answer: 100, min: 0, max: 200 };
    expect(scoreNumber(e, 101)).toBe(1000); // err 0.01
    expect(scoreNumber(e, 150)).toBe(0); // err 0.5
    expect(scoreNumber(e, 110)).toBe(816); // err 0.1 -> 1000*0.4/0.49
  });
  it('answer 0 uses range', () => {
    const z = { answer: 0, min: -100, max: 100 };
    expect(scoreNumber(z, 2)).toBe(1000);
    expect(scoreNumber(z, 100)).toBe(0);
  });
  it('negative range', () => {
    const n = { answer: -40, min: -100, max: -10 };
    expect(scoreNumber(n, -40)).toBe(1000);
    expect(scoreNumber(n, -60)).toBe(0);
    expect(scoreNumber(n, -20)).toBe(0);
    expect(scoreNumber(n, -39.6)).toBe(1000);
  });
});

describe('map scoring', () => {
  const jkt = { lat: -6.2088, lng: 106.8456 };
  it('haversine Jakarta-Surabaya', () =>
    expect(Math.abs(haversineKm(jkt, { lat: -7.2575, lng: 112.7521 }) - 663)).toBeLessThan(5));
  const q = { ...jkt, fullRadiusKm: 50, maxDistanceKm: 2000 };
  it('inside radius', () => expect(scoreMap(q, -6.2, 106.8)).toBe(1000));
  const m = { lat: 0, lng: 0, fullRadiusKm: 100, maxDistanceKm: 300 };
  const km = 111.19492664455873; // 1 degree of latitude on the 6371 km sphere
  it('exactly at full radius', () => expect(scoreMap(m, 100 / km, 0)).toBe(1000));
  it('exactly at max distance', () => expect(scoreMap(m, 300 / km, 0)).toBe(0));
  it('midway', () => {
    const m = { lat: 0, lng: 0, fullRadiusKm: 100, maxDistanceKm: 300 };
    expect(Math.abs(scoreMap(m, 0, 200 / 111.195) - 500)).toBeLessThanOrEqual(2);
  });
  it('beyond max', () => expect(scoreMap(q, 40, -100)).toBe(0));
});

describe('scoreOrder', () => {
  it('2 of 4', () => expect(scoreOrder(2, 4)).toBe(500));
});
