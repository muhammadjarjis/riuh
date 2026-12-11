import type { Clock } from '../src/room';
import { demoQuiz, type AnswerValue, type MultipleChoiceQuestion, type Question, type Quiz } from '@riuh/shared';

export type FakeClock = Clock & { tick(ms: number): void; skip(ms: number): void; time: number };

export const createFakeClock = (start = 1_000_000): FakeClock => {
  let time = start;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  return {
    get time() {
      return time;
    },
    now: () => time,
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { at: time + ms, fn });
      return id;
    },
    clearTimeout(handle) {
      timers.delete(handle as number);
    },
    // Move time without firing timers (simulates a late-running timer).
    skip(ms) {
      time += ms;
    },
    // Advance in due-time order so timers fire with now() equal to their due time.
    tick(ms) {
      const target = time + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        timers.delete(due[0]);
        time = Math.max(time, due[1].at);
        due[1].fn();
      }
      time = target;
    },
  };
};

export const choice = (index: number): AnswerValue => ({ kind: 'choice', index });
export const correctOf = (q: Question): number => (q as MultipleChoiceQuestion).correctIndex;
export const asChoice = (r: unknown) => r as { kind: 'choice'; correctIndex: number; counts: number[] };

/** The demo's multiple-choice questions only, for tests that answer with choices. */
export const mcDemo: Quiz = { ...demoQuiz, questions: demoQuiz.questions.filter((q) => q.type === 'multiple_choice') };
