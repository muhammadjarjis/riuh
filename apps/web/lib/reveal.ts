import { haversineKm } from '@riuh/shared';

type LatLng = { lat: number; lng: number };

/** Position of `value` on a min..max line, 0-100, clamped. */
export const linePercent = (value: number, min: number, max: number): number =>
  Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));

/** Row per dot (input order) so dots closer than `gapPct` along the line go on different rows. */
export const stackRows = (percents: number[], gapPct: number): number[] => {
  const lastInRow: number[] = [];
  const rows = new Array<number>(percents.length);
  percents
    .map((p, i) => [p, i] as const)
    .sort((a, b) => a[0] - b[0])
    .forEach(([p, i]) => {
      let row = lastInRow.findIndex((last) => p - last >= gapPct);
      if (row === -1) row = lastInRow.length;
      lastInRow[row] = p;
      rows[i] = row;
    });
  return rows;
};

/** Closed ring of `steps` + 1 [lng, lat] points at `radiusKm` around `center` (GeoJSON order). */
// shortcut: points are plain great-circle offsets, so a ring crossing the antimeridian or a pole is drawn wrong; upgrade by splitting the polygon if such questions matter.
export const ringPolygon = (center: LatLng, radiusKm: number, steps = 64): [number, number][] => {
  const R = 6371;
  const d = radiusKm / R;
  const la = (center.lat * Math.PI) / 180;
  const lo = (center.lng * Math.PI) / 180;
  const ring: [number, number][] = [];
  for (let i = 0; i < steps; i++) {
    const b = (2 * Math.PI * i) / steps;
    const lat = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    const lng = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(lat));
    ring.push([(((lng * 180) / Math.PI + 540) % 360) - 180, (lat * 180) / Math.PI]);
  }
  ring.push(ring[0]!);
  return ring;
};

/** Guesses within `fraction` of the answer; `scaleIfZero` (the range) replaces |answer| when the answer is 0, as in scoring. */
export const withinFraction = (guesses: number[], answer: number, fraction: number, scaleIfZero: number): number => {
  const tolerance = fraction * (answer !== 0 ? Math.abs(answer) : scaleIfZero);
  return guesses.filter((g) => Math.abs(g - answer) <= tolerance).length;
};

export const medianKm = (values: number[]): number | null => {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};

export const pinDistancesKm = (target: LatLng, pins: LatLng[]): number[] => pins.map((p) => haversineKm(target, p));

/** Frame the outer ring too only when it is at most 3x the spread of the pins (else it would shrink them to dots). No pins: always. */
export const showMaxRing = (target: LatLng, pins: LatLng[], sortedRings: number[]): boolean => {
  const max = sortedRings[sortedRings.length - 1];
  if (max === undefined) return false;
  if (pins.length === 0) return true;
  return max <= 3 * Math.max(...pinDistancesKm(target, pins));
};
