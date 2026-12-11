import { describe, expect, it } from 'vitest';
import { haversineKm } from '@riuh/shared';
import { linePercent, medianKm, ringPolygon, showMaxRing, stackRows, withinFraction } from './reveal';

describe('reveal helpers', () => {
  it('places values on the line, clamped', () => {
    expect(linePercent(20, 20, 50)).toBe(0);
    expect(linePercent(35, 20, 50)).toBe(50);
    expect(linePercent(99, 20, 50)).toBe(100);
    expect(linePercent(-5, 20, 50)).toBe(0);
  });
  it('stacks overlapping dots into rows and leaves distant ones flat', () => {
    expect(stackRows([10, 10.5, 50, 10.2], 2)).toEqual([0, 2, 0, 1]);
    expect(stackRows([5, 50, 95], 2)).toEqual([0, 0, 0]);
  });
  it('builds a closed ring at the given radius', () => {
    const c = { lat: -7.6, lng: 110.2 };
    const ring = ringPolygon(c, 25, 32);
    expect(ring).toHaveLength(33);
    expect(ring[0]).toEqual(ring[32]);
    for (const [lng, lat] of ring) expect(haversineKm(c, { lat, lng })).toBeCloseTo(25, 1);
  });
  it('counts guesses within a fraction of the answer, using the fallback scale for 0', () => {
    expect(withinFraction([27, 30, 33, 34, 40], 30, 0.1, 30)).toBe(3);
    expect(withinFraction([-1, 0, 4, 6], 0, 0.1, 50)).toBe(3);
  });
  it('takes the median distance', () => {
    expect(medianKm([5, 1, 3])).toBe(3);
    expect(medianKm([1, 3])).toBe(2);
    expect(medianKm([])).toBeNull();
  });
  it('frames the max ring only when it is within 3x the pin spread', () => {
    const t = { lat: 0, lng: 0 };
    const pins = [{ lat: 0, lng: 1 }]; // about 111 km
    expect(showMaxRing(t, pins, [50, 300])).toBe(true);
    expect(showMaxRing(t, pins, [50, 2000])).toBe(false);
    expect(showMaxRing(t, [], [50, 2000])).toBe(true);
    expect(showMaxRing(t, pins, [])).toBe(false);
  });
});
