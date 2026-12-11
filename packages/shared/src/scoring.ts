import type { MapQuestion, NumberQuestion } from './quiz';

export const scoreMultipleChoice = (correct: boolean, elapsedMs: number, timeLimitMs: number): number => {
  if (!correct) return 0;
  const fraction = Math.min(Math.max(elapsedMs, 0), timeLimitMs) / timeLimitMs;
  return Math.round(1000 - 500 * fraction);
};

// 1000 at/below `full`, 0 at/above `zero`, linear between.
const linear = (x: number, full: number, zero: number): number =>
  x <= full ? 1000 : x >= zero ? 0 : Math.round((1000 * (zero - x)) / (zero - full));

export const scoreNumber = (q: Pick<NumberQuestion, 'answer' | 'min' | 'max'>, value: number): number => {
  const err = Math.abs(value - q.answer) / (q.answer !== 0 ? Math.abs(q.answer) : q.max - q.min);
  return linear(err, 0.01, 0.5);
};

export const haversineKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }): number => {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
};

export const scoreMap = (
  q: Pick<MapQuestion, 'lat' | 'lng' | 'fullRadiusKm' | 'maxDistanceKm'>,
  lat: number,
  lng: number,
): number => linear(haversineKm(q, { lat, lng }), q.fullRadiusKm, q.maxDistanceKm);

export const scoreOrder = (correctCount: number, total: number): number =>
  Math.round((1000 * correctCount) / total);

export type RankInput = { id: string; score: number; totalAnswerMs: number };

export const rankPlayers = (players: RankInput[]): Array<RankInput & { rank: number }> => {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.totalAnswerMs - b.totalAnswerMs);
  let rank = 0;
  return sorted.map((p, i) => {
    if (i === 0 || p.score !== sorted[i - 1].score) rank = i + 1;
    return { ...p, rank };
  });
};
