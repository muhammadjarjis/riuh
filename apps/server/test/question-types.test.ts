import { describe, expect, it } from 'vitest';
import { haversineKm, scoreMap, scoreNumber, type AnswerValue, type Question, type ServerMessage } from '@riuh/shared';
import { Room } from '../src/room';
import { botAnswer, canonicalAnswer, makeShuffle, publicQuestion, scoreAnswer, validateAnswer } from '../src/question-types';
import { createFakeClock } from './fake-clock';

const t = 20000;
const num: Question = { type: 'number', prompt: 'n', answer: 100, min: 0, max: 500, unit: 'km', timeLimitMs: t };
const map: Question = { type: 'map', prompt: 'm', lat: -6.2, lng: 106.8, fullRadiusKm: 50, maxDistanceKm: 2000, timeLimitMs: t };
const order: Question = { type: 'order', prompt: 'o', items: ['a', 'b', 'c', 'd'], timeLimitMs: t };

const seeded = (seed = 1) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

describe('makeShuffle', () => {
  it('is null for non-order questions', () => expect(makeShuffle(num, Math.random)).toBeNull());
  it('is a permutation and never identity, even when the RNG would produce identity', () => {
    for (const r of [() => 0.999999, () => 0, () => 0.5, seeded(7)]) {
      const s = makeShuffle(order, r)!;
      expect([...s].sort()).toEqual([0, 1, 2, 3]);
      expect(s).not.toEqual([0, 1, 2, 3]);
    }
  });
  it('publicQuestion hides answers and shows the shuffled items', () => {
    expect(publicQuestion(num, null)).toEqual({ type: 'number', prompt: 'n', min: 0, max: 500, unit: 'km', timeLimitMs: t });
    expect(publicQuestion(map, null)).toEqual({ type: 'map', prompt: 'm', timeLimitMs: t });
    expect(publicQuestion(order, [1, 0, 3, 2])).toMatchObject({ items: ['b', 'a', 'd', 'c'] });
  });
});

describe('validateAnswer', () => {
  const bad: Array<[string, Question, number[] | null, AnswerValue]> = [
    ['choice on a number question', num, null, { kind: 'choice', index: 0 }],
    ['number below min', num, null, { kind: 'number', value: -1 }],
    ['number above max', num, null, { kind: 'number', value: 501 }],
    ['NaN', num, null, { kind: 'number', value: NaN }],
    ['pin lat 200', map, null, { kind: 'pin', lat: 200, lng: 0 }],
    ['pin lng 181', map, null, { kind: 'pin', lat: 0, lng: 181 }],
    ['number on a map question', map, null, { kind: 'number', value: 1 }],
    ['order with duplicates', order, [1, 0, 3, 2], { kind: 'order', order: [0, 0, 1, 2] }],
    ['order too short', order, [1, 0, 3, 2], { kind: 'order', order: [0, 1, 2] }],
    ['order out of range', order, [1, 0, 3, 2], { kind: 'order', order: [0, 1, 2, 4] }],
    ['pin on an order question', order, [1, 0, 3, 2], { kind: 'pin', lat: 0, lng: 0 }],
  ];
  it.each(bad)('rejects %s', (_n, q, s, a) => expect(validateAnswer(q, s, a)).toBeNull());
  it('accepts well-formed answers', () => {
    expect(validateAnswer(num, null, { kind: 'number', value: 0 })).not.toBeNull();
    expect(validateAnswer(map, null, { kind: 'pin', lat: 90, lng: -180 })).not.toBeNull();
    expect(validateAnswer(order, [1, 0, 3, 2], { kind: 'order', order: [3, 2, 1, 0] })).not.toBeNull();
  });
});

describe('scoring and bots', () => {
  it('order: displayed answer mapped back scores by correct-item positions', () => {
    const shuffle = [2, 0, 3, 1]; // displayed = c a d b
    // player rebuilds a,b,c,d => displayed indices of items 0,1,2,3
    const perfect: AnswerValue = { kind: 'order', order: [1, 3, 0, 2] };
    expect(canonicalAnswer(shuffle, perfect)).toEqual({ kind: 'order', order: [0, 1, 2, 3] });
    expect(scoreAnswer(order, shuffle, perfect, 0)).toBe(1000);
    expect(scoreAnswer(order, shuffle, { kind: 'order', order: [3, 1, 0, 2] }, 0)).toBe(500); // b,a,c,d
  });
  it('bots always give valid answers of their own kind', () => {
    const r = seeded(3);
    const shuffle = makeShuffle(order, r);
    for (let i = 0; i < 200; i++) for (const [q, s] of [[num, null], [map, null], [order, shuffle]] as const) {
      expect(validateAnswer(q, s, botAnswer(q, s, r))).not.toBeNull();
    }
  });
  it('bot number spreads by range when the answer is 0', () => {
    const z: Question = { ...num, answer: 0, min: -100, max: 100 };
    const vals = [0.1, 0.5, 0.9].map((x) => (botAnswer(z, null, () => x) as { value: number }).value);
    expect(new Set(vals).size).toBe(3);
    expect(vals.every((v) => v >= -100 && v <= 100)).toBe(true);
  });
  it('bot number stays within +-30% and map within 0.6 x maxDistance', () => {
    const r = () => 0; // N = -0.3
    expect(botAnswer(num, null, r)).toEqual({ kind: 'number', value: 70 });
    const a = botAnswer(map, null, seeded(9)) as { lat: number; lng: number };
    expect(haversineKm(map as never, a)).toBeLessThanOrEqual(0.6 * 2000 + 1);
  });
});

// one full game per new type: 2 players + 2 bots, shapes and points match shared scoring
const play = (q: Question, answers: [AnswerValue, AnswerValue], random = seeded(5)) => {
  const clock = createFakeClock();
  const sent: Array<{ to: string; msg: ServerMessage }> = [];
  const room = new Room('ABC123', 'h', { title: 't', questions: [q] }, { clock, random, send: (to, msg) => sent.push({ to, msg }) });
  const ids = ['Rina', 'Budi'].map((n) => {
    const r = room.join(n);
    if ('error' in r) throw new Error(r.error);
    return r.playerId;
  });
  room.addBots(3);
  room.start();
  const display = room.snapshotFor(ids[0]).question;
  return { room, clock, ids, display, answer: () => ids.forEach((id, i) => room.answer(id, 0, answers[i])), sent };
};

describe('full games', () => {
  it('number', () => {
    const g = play(num, [{ kind: 'number', value: 100 }, { kind: 'number', value: 500 }]);
    g.answer();
    g.clock.tick(t + 600);
    const s = g.room.snapshotFor('host');
    expect(s.phase).toBe('reveal');
    expect(s.reveal).toMatchObject({ kind: 'number', answer: 100 });
    expect((s.reveal as { guesses: number[] }).guesses).toHaveLength(5);
    expect(s.reveal!.points[g.ids[0]]).toBe(1000);
    expect(s.reveal!.points[g.ids[1]]).toBe(scoreNumber(num as never, 500));
  });

  it('map', () => {
    const g = play(map, [{ kind: 'pin', lat: -6.2, lng: 106.8 }, { kind: 'pin', lat: -7.2575, lng: 112.7521 }]);
    g.answer();
    g.clock.tick(t + 600);
    const s = g.room.snapshotFor('host');
    expect(s.reveal).toMatchObject({ kind: 'pin', lat: -6.2, lng: 106.8, fullRadiusKm: 50, maxDistanceKm: 2000 });
    expect((s.reveal as { pins: unknown[] }).pins).toHaveLength(5);
    expect(s.reveal!.points[g.ids[0]]).toBe(1000);
    expect(s.reveal!.points[g.ids[1]]).toBe(scoreMap(map as never, -7.2575, 112.7521));
  });

  it('order: stable shuffle, displayed order mapped back, canonical result values', () => {
    const g = play(order, [{ kind: 'order', order: [0, 1, 2, 3] }, { kind: 'order', order: [0, 1, 2, 3] }]);
    const shown = (g.display as { items: string[] }).items;
    expect(shown).not.toEqual(order.items);
    expect([...shown].sort()).toEqual(order.items);
    // stable: host, a resumed player and later snapshots see the same list
    expect(g.room.snapshotFor('host').question).toEqual(g.display);
    g.clock.tick(5000);
    expect(g.room.snapshotFor(g.ids[1]).question).toEqual(g.display);
    // Rina rebuilds the correct order from the displayed list; Budi submits it as displayed
    const rebuilt = order.items.map((item) => shown.indexOf(item));
    const finished = vi_fn();
    g.room.onFinished = finished;
    g.room.answer(g.ids[0], 0, { kind: 'order', order: rebuilt });
    g.room.answer(g.ids[1], 0, { kind: 'order', order: [0, 1, 2, 3] });
    g.clock.tick(t + 600);
    const s = g.room.snapshotFor('host');
    expect(s.reveal).toMatchObject({ kind: 'order', items: order.items });
    expect(s.reveal!.points[g.ids[0]]).toBe(1000);
    const budiCorrect = shown.map((x, i) => (x === order.items[i] ? 1 : 0)).reduce((a: number, b) => a + b, 0);
    expect(s.reveal!.points[g.ids[1]]).toBe(Math.round((1000 * budiCorrect) / 4));
    g.room.next();
    g.room.next();
    g.room.next();
    const result = finished.calls[0];
    expect(result.answers.find((a) => a.playerId === g.ids[0])!.value).toEqual({ kind: 'order', order: [0, 1, 2, 3] });
  });

  it('wrong-kind and out-of-range answers are ignored and do not lock the player', () => {
    const g = play(num, [{ kind: 'choice', index: 0 }, { kind: 'number', value: 9999 }]);
    g.answer();
    expect(g.room.snapshotFor(g.ids[0]).you?.answered).toBeNull();
    expect(g.room.snapshotFor('host').players.filter((p) => !p.isBot).some((p) => p.answered)).toBe(false);
    g.room.answer(g.ids[0], 0, { kind: 'number', value: 100 });
    expect(g.room.snapshotFor(g.ids[0]).you?.answered).toEqual({ kind: 'number', value: 100 });
  });
});

function vi_fn() {
  const calls: Array<Parameters<Room['onFinished']>[0]> = [];
  const fn = ((r: Parameters<Room['onFinished']>[0]) => void calls.push(r)) as ((r: Parameters<Room['onFinished']>[0]) => void) & { calls: typeof calls };
  fn.calls = calls;
  return fn;
}
