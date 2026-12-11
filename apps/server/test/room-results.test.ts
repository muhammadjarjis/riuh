import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoQuiz } from '@riuh/shared';
import { Room, type GameResult } from '../src/room';
import { asChoice, choice, correctOf, createFakeClock, type FakeClock } from './fake-clock';

let clock: FakeClock;
let room: Room;
let onFinished: ReturnType<typeof vi.fn<(r: GameResult) => void>>;

const join = (nick: string) => {
  const r = room.join(nick);
  if ('error' in r) throw new Error(r.error);
  return r.playerId;
};
const correct = (i: number) => correctOf(demoQuiz.questions[i]);

beforeEach(() => {
  clock = createFakeClock();
  room = new Room('ABC123', 'host-token', demoQuiz, { clock, random: () => 0.5, send: () => {} });
  onFinished = vi.fn();
  room.onFinished = onFinished;
});

describe('Room results', () => {
  it('full game: one call, real players and their answers only', () => {
    const a = join('Rina');
    const idle = join('Budi');
    room.addBots(2);
    const t0 = clock.now();
    room.start();
    for (let i = 0; i < demoQuiz.questions.length; i++) {
      if (i === 0) clock.tick(2000);
      room.answer(a, i, choice(correct(i)));
      clock.tick(demoQuiz.questions[i].timeLimitMs + 600); // question times out, reveal
      room.next(); // leaderboard
      room.next(); // next question or podium
    }
    expect(room.phase).toBe('podium');
    expect(onFinished).toHaveBeenCalledTimes(1);
    const r = onFinished.mock.calls[0][0];
    expect(r.questionsPlayed).toBe(demoQuiz.questions.length);
    expect(r.startedAt).toBe(t0);
    expect(r.players.map((p) => p.id).sort()).toEqual([a, idle].sort());
    expect(r.players.find((p) => p.id === idle)).toMatchObject({ nickname: 'Budi', score: 0 });
    expect(r.answers.every((x) => x.playerId === a)).toBe(true);
    expect(r.answers).toHaveLength(demoQuiz.questions.length);
    expect(r.answers[0]).toMatchObject({ questionIndex: 0, value: choice(correct(0)), receivedAt: t0 + 2000 });
    room.next(); // podium -> ended
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('host end during question 2 reports 1 question played', () => {
    join('Rina');
    room.start();
    clock.tick(demoQuiz.questions[0].timeLimitMs + 600);
    room.next();
    room.next();
    expect(room.snapshotFor('host').questionIndex).toBe(1);
    room.end();
    expect(onFinished.mock.calls[0][0].questionsPlayed).toBe(1);
  });

  it('host end during question 1 saves nothing', () => {
    join('Rina');
    room.start();
    room.end();
    expect(onFinished).not.toHaveBeenCalled();
  });

  it('end() in lobby saves nothing', () => {
    join('Rina');
    room.end();
    expect(onFinished).not.toHaveBeenCalled();
  });
});
