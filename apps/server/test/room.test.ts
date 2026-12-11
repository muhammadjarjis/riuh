import { beforeEach, describe, expect, it } from 'vitest';
import { demoQuiz, rankPlayers, type ServerMessage } from '@riuh/shared';
import { Room } from '../src/room';
import { asChoice, choice, correctOf, createFakeClock, mcDemo, type FakeClock } from './fake-clock';

let clock: FakeClock;
let sent: Array<{ to: string; msg: ServerMessage }>;
let room: Room;

const joinOk = (nick: string) => {
  const r = room.join(nick);
  if ('error' in r) throw new Error(r.error);
  return r;
};

beforeEach(() => {
  clock = createFakeClock();
  sent = [];
  room = new Room('ABC123', 'host-token', demoQuiz, {
    clock,
    random: Math.random,
    send: (to, msg) => sent.push({ to, msg }),
  });
});

describe('Room', () => {
  it('start() enters question 0 without leaking correctIndex, endsAt = now + 20000', () => {
    joinOk('Rina');
    const t0 = clock.now();
    room.start();
    const snap = room.snapshotFor('host');
    expect(snap.phase).toBe('question');
    expect(snap.question).not.toBeNull();
    expect(snap.question).not.toHaveProperty('correctIndex');
    expect(snap.endsAt).toBe(t0 + 20000);
    expect(snap.you).toBeNull();
  });

  it('correct answer at +5s scores 875 and reveals on timeout', () => {
    const { playerId } = joinOk('Rina');
    joinOk('Budi');
    room.start();
    clock.tick(5000);
    room.answer(playerId, 0, choice(1));
    clock.tick(15500);
    const snap = room.snapshotFor('host');
    expect(snap.phase).toBe('reveal');
    expect(asChoice(snap.reveal).correctIndex).toBe(1);
    expect(snap.reveal?.points[playerId]).toBe(875);
    expect(asChoice(snap.reveal).counts.reduce((a, b) => a + b, 0)).toBe(1);
    expect(snap.players.find((p) => p.id === playerId)?.score).toBe(875);
  });

  it('ignores a second answer from the same player', () => {
    const { playerId } = joinOk('Rina');
    joinOk('Budi');
    room.start();
    clock.tick(5000);
    room.answer(playerId, 0, choice(1));
    room.answer(playerId, 0, choice(0));
    clock.tick(15500);
    const snap = room.snapshotFor('host');
    expect(snap.reveal?.points[playerId]).toBe(875);
    expect(asChoice(snap.reveal).counts).toEqual([0, 1, 0, 0]);
  });

  it('accepts an answer at endsAt+400 and rejects one at endsAt+600', () => {
    const a = joinOk('Rina');
    const b = joinOk('Budi');
    room.start();
    clock.tick(20400);
    room.answer(a.playerId, 0, choice(1));
    expect(room.phase).toBe('question');
    clock.tick(200);
    expect(room.phase).toBe('reveal'); // timer fired at +500
    room.answer(b.playerId, 0, choice(1));
    const snap = room.snapshotFor('host');
    expect(asChoice(snap.reveal).counts).toEqual([0, 1, 0, 0]);
    expect(snap.reveal?.points[b.playerId]).toBe(0);
  });

  it('time check rejects at endsAt+600 and accepts exactly endsAt+500 while still in question phase', () => {
    const a = joinOk('Rina');
    const b = joinOk('Budi');
    room.start();
    clock.skip(20600); // timer has not fired yet
    expect(room.phase).toBe('question');
    room.answer(a.playerId, 0, choice(1));
    expect(room.snapshotFor(a.playerId).you?.answered).toBeNull();

    room = new Room('ABC123', 'host-token', demoQuiz, { clock, random: Math.random, send: () => {} });
    const c = joinOk('Cici');
    joinOk('Dodi');
    room.start();
    clock.skip(20500);
    expect(room.phase).toBe('question');
    room.answer(c.playerId, 0, choice(1));
    expect(room.snapshotFor(c.playerId).you?.answered).toEqual(choice(1));
    clock.tick(1);
    expect(room.snapshotFor('host').reveal?.points[c.playerId]).toBe(500);
    expect(b.playerId).toBeDefined();
  });

  it('player tokens do not depend on deps.random', () => {
    const r = new Room('X', 'h', demoQuiz, { clock, random: () => 0, send: () => {} });
    const t = [r.join('a'), r.join('b')].map((x) => ('playerToken' in x ? x.playerToken : ''));
    expect(t[0]).not.toBe(t[1]);
    expect(t[0]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('reveals immediately when every player has answered', () => {
    const a = joinOk('Rina');
    const b = joinOk('Budi');
    room.start();
    clock.tick(3000);
    room.answer(a.playerId, 0, choice(1));
    expect(room.phase).toBe('question');
    room.answer(b.playerId, 0, choice(2));
    expect(room.phase).toBe('reveal');
  });

  it('rejects duplicate nickname (trimmed, case-insensitive)', () => {
    joinOk('Rina');
    expect(room.join(' rina ')).toEqual({ error: 'nickname_taken' });
  });

  it('rejects the 51st join', () => {
    for (let i = 0; i < 50; i++) joinOk(`p${i}`);
    expect(room.join('extra')).toEqual({ error: 'room_full' });
  });

  it('next() through the last question reaches podium with ranking from rankPlayers', () => {
    room = new Room('ABC123', 'host-token', mcDemo, { clock, random: Math.random, send: (to, msg) => sent.push({ to, msg }) });
    const a = joinOk('Rina');
    const b = joinOk('Budi');
    room.start();
    for (let q = 0; q < mcDemo.questions.length; q++) {
      clock.tick(2000);
      room.answer(a.playerId, q, choice(correctOf(mcDemo.questions[q])));
      room.answer(b.playerId, q, choice((correctOf(mcDemo.questions[q]) + 1) % 4));
      expect(room.phase).toBe('reveal');
      room.next();
      expect(room.phase).toBe('leaderboard');
      room.next();
    }
    expect(room.phase).toBe('podium');
    const snap = room.snapshotFor('host');
    const expected = rankPlayers(
      snap.players.map((p) => ({ id: p.id, score: p.score, totalAnswerMs: 2000 * mcDemo.questions.length })),
    ).map((p) => ({ id: p.id, rank: p.rank }));
    expect(snap.ranking).toEqual(expected);
    expect(snap.ranking[0]).toEqual({ id: a.playerId, rank: 1 });
    room.next();
    expect(room.phase).toBe('ended');
    expect(room.join('Late')).toEqual({ error: 'game_over' });
  });

  it('ignores an answer with the wrong questionIndex', () => {
    const a = joinOk('Rina');
    joinOk('Budi');
    room.start();
    room.answer(a.playerId, 3, choice(1));
    expect(room.snapshotFor(a.playerId).you?.answered).toBeNull();
    expect(room.snapshotFor('host').players.find((p) => p.id === a.playerId)?.answered).toBe(false);
  });

  it('end() goes to podium from any phase; late joiner can answer current question', () => {
    joinOk('Rina');
    room.start();
    clock.tick(4000);
    const late = joinOk('Late');
    room.answer(late.playerId, 0, choice(1));
    expect(room.snapshotFor(late.playerId).you?.answered).toEqual(choice(1));
    room.end();
    expect(room.phase).toBe('podium');
    clock.tick(30000); // stale timer must not fire
    expect(room.phase).toBe('podium');
  });

  it('pushes state to host and connected players; resume returns same id', () => {
    const a = joinOk('Rina');
    expect(room.hostConnect('nope')).toBe(false);
    expect(room.hostConnect('host-token')).toBe(true);
    sent.length = 0;
    room.start();
    expect(sent.map((s) => s.to).sort()).toEqual(['host', a.playerId].sort());
    room.playerDisconnect(a.playerId);
    expect(room.snapshotFor('host').players[0].connected).toBe(false);
    expect(room.resume(a.playerToken)).toEqual({ playerId: a.playerId });
    expect(room.resume('bad')).toEqual({ error: 'bad_token' });
    expect(room.snapshotFor('host').players[0].connected).toBe(true);
  });
});
