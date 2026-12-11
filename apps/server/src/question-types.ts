import { buildReveal as buildSharedReveal, scoreMap, scoreMultipleChoice, scoreNumber, scoreOrder } from '@riuh/shared';
import type { AnswerValue, PublicQuestion, Question, RevealPayload } from '@riuh/shared';

// `shuffle` (order questions only): displayed[d] = items[shuffle[d]]. Player order answers index the displayed list.

export const makeShuffle = (q: Question, random: () => number): number[] | null => {
  if (q.type !== 'order') return null;
  const s = q.items.map((_, i) => i);
  for (let i = s.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [s[i], s[j]] = [s[j], s[i]];
  }
  // identity would show the answer; rotating by one is never identity for n >= 2
  return s.every((v, i) => v === i) ? [...s.slice(1), s[0]] : s;
};

export const publicQuestion = (q: Question, shuffle: number[] | null): PublicQuestion => {
  switch (q.type) {
    case 'multiple_choice':
      return { type: q.type, prompt: q.prompt, options: q.options, timeLimitMs: q.timeLimitMs };
    case 'number':
      return { type: q.type, prompt: q.prompt, min: q.min, max: q.max, unit: q.unit, timeLimitMs: q.timeLimitMs };
    case 'map':
      return { type: q.type, prompt: q.prompt, timeLimitMs: q.timeLimitMs };
    case 'order':
      return { type: q.type, prompt: q.prompt, items: shuffle!.map((i) => q.items[i]), timeLimitMs: q.timeLimitMs };
  }
};

/** Returns the answer if it fits the question, else null. Order answers stay in displayed space. */
export const validateAnswer = (q: Question, shuffle: number[] | null, a: AnswerValue): AnswerValue | null => {
  switch (q.type) {
    case 'multiple_choice':
      return a.kind === 'choice' && Number.isInteger(a.index) && a.index >= 0 && a.index < q.options.length ? a : null;
    case 'number':
      return a.kind === 'number' && Number.isFinite(a.value) && a.value >= q.min && a.value <= q.max ? a : null;
    case 'map':
      return a.kind === 'pin' && Math.abs(a.lat) <= 90 && Math.abs(a.lng) <= 180 ? a : null;
    case 'order': {
      if (a.kind !== 'order' || a.order.length !== shuffle!.length) return null;
      const seen = new Set(a.order);
      return seen.size === a.order.length && a.order.every((d) => Number.isInteger(d) && d >= 0 && d < a.order.length) ? a : null;
    }
  }
};

/** Order answers: displayed index -> correct-item index. Other kinds unchanged. */
export const canonicalAnswer = (shuffle: number[] | null, a: AnswerValue): AnswerValue =>
  a.kind === 'order' && shuffle ? { kind: 'order', order: a.order.map((d) => shuffle[d]) } : a;

export const scoreAnswer = (q: Question, shuffle: number[] | null, answer: AnswerValue, elapsedMs: number): number => {
  const a = canonicalAnswer(shuffle, answer);
  if (q.type === 'multiple_choice') return a.kind === 'choice' ? scoreMultipleChoice(a.index === q.correctIndex, elapsedMs, q.timeLimitMs) : 0;
  if (q.type === 'number') return a.kind === 'number' ? scoreNumber(q, a.value) : 0;
  if (q.type === 'map') return a.kind === 'pin' ? scoreMap(q, a.lat, a.lng) : 0;
  return a.kind === 'order' ? scoreOrder(a.order.filter((item, pos) => item === pos).length, q.items.length) : 0;
};

export const buildReveal = (q: Question, shuffle: number[] | null, answers: AnswerValue[]): RevealPayload =>
  buildSharedReveal(q, answers.map((a) => canonicalAnswer(shuffle, a)));

export const botAnswer = (q: Question, shuffle: number[] | null, random: () => number): AnswerValue => {
  switch (q.type) {
    case 'multiple_choice': {
      let index = q.correctIndex;
      if (random() >= 0.6) {
        const wrong = q.options.map((_, i) => i).filter((i) => i !== q.correctIndex);
        index = wrong[Math.floor(random() * wrong.length)];
      }
      return { kind: 'choice', index };
    }
    case 'number': {
      const r = random();
      const value = q.answer !== 0 ? q.answer * (1 + (r * 2 - 1) * 0.3) : (r * 2 - 1) * 0.3 * (q.max - q.min); // answer 0: spread by range
      return { kind: 'number', value: Math.min(q.max, Math.max(q.min, value)) };
    }
    case 'map': {
      const rad = Math.PI / 180;
      const bearing = random() * 2 * Math.PI;
      const angular = (random() * 0.6 * q.maxDistanceKm) / 6371;
      const lat1 = q.lat * rad;
      const lat2 = Math.asin(Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing));
      const lng2 =
        q.lng * rad +
        Math.atan2(Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1), Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2));
      return { kind: 'pin', lat: Math.max(-90, Math.min(90, lat2 / rad)), lng: ((((lng2 / rad + 180) % 360) + 360) % 360) - 180 };
    }
    case 'order': {
      // displayed index of each correct item, in correct order
      const order = q.items.map((_, pos) => shuffle!.indexOf(pos));
      if (random() >= 0.4) {
        for (let n = 1 + Math.floor(random() * 2); n > 0; n--) {
          const i = Math.floor(random() * order.length);
          const j = (i + 1 + Math.floor(random() * (order.length - 1))) % order.length; // j != i
          [order[i], order[j]] = [order[j], order[i]];
        }
      }
      return { kind: 'order', order };
    }
  }
};
