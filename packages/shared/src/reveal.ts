import type { AnswerValue, RevealPayload } from './protocol';
import type { Question } from './quiz';

/** Reveal over canonical answers (order answers index the correct `items`). Wrong-kind answers are ignored. */
export const buildReveal = (q: Question, answers: AnswerValue[]): RevealPayload => {
  switch (q.type) {
    case 'multiple_choice': {
      const counts = q.options.map(() => 0);
      for (const a of answers) if (a.kind === 'choice' && a.index < counts.length) counts[a.index]++;
      return { kind: 'choice', correctIndex: q.correctIndex, counts };
    }
    case 'number':
      return { kind: 'number', answer: q.answer, guesses: answers.flatMap((a) => (a.kind === 'number' ? [a.value] : [])) };
    case 'map':
      return {
        kind: 'pin',
        lat: q.lat,
        lng: q.lng,
        fullRadiusKm: q.fullRadiusKm,
        maxDistanceKm: q.maxDistanceKm,
        pins: answers.flatMap((a) => (a.kind === 'pin' ? [{ lat: a.lat, lng: a.lng }] : [])),
      };
    case 'order': {
      // per position: how many players put the right item there
      const correctAtPosition = q.items.map(() => 0);
      for (const a of answers) if (a.kind === 'order') a.order.forEach((item, pos) => item === pos && correctAtPosition[pos]++);
      return { kind: 'order', items: q.items, correctAtPosition };
    }
  }
};
