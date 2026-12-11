import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoQuiz, type ServerMessage } from '@riuh/shared';
import { Room } from '../src/room';
import { asChoice, choice, correctOf, createFakeClock, type FakeClock } from './fake-clock';

let clock: FakeClock;
let sent: Array<{ to: string; msg: ServerMessage }>;
let room: Room;
let random: () => number;

const joinOk = (nick: string) => {
  const r = room.join(nick);
  if ('error' in r) throw new Error(r.error);
  return r;
};

beforeEach(() => {
  clock = createFakeClock();
  sent = [];
  random = () => 0;
  room = new Room('ABC123', 'host-token', demoQuiz, {
    clock,
    random: () => random(),
    send: (to, msg) => sent.push({ to, msg }),
  });
});

describe('reconnect and late join', () => {
  it('resume after the question ended keeps id, score, answeredChoice, and sees reveal', () => {
    const a = joinOk('Rina');
    joinOk('Budi');
    room.start();
    clock.tick(5000);
    room.answer(a.playerId, 0, choice(1));
    room.playerDisconnect(a.playerId);
    clock.tick(15500);
    const r = room.resume(a.playerToken);
    expect(r).toEqual({ playerId: a.playerId });
    const snap = room.snapshotFor(a.playerId);
    expect(snap.phase).toBe('reveal');
    expect(snap.you).toEqual({ playerId: a.playerId, score: 875, answered: choice(1) });
  });

  it('resume with a wrong token is bad_token', () => {
    expect(room.resume('wrong')).toEqual({ error: 'bad_token' });
  });

  it('late join during question 2 scores 0 and may answer before endsAt', () => {
    const a = joinOk('Rina');
    room.start();
    room.answer(a.playerId, 0, choice(1));
    clock.tick(100);
    room.next();
    room.next();
    expect(room.snapshotFor('host').questionIndex).toBe(1);
    clock.tick(3000);
    const late = joinOk('Late');
    expect(room.snapshotFor(late.playerId).you?.score).toBe(0);
    room.answer(late.playerId, 1, choice(0));
    expect(room.snapshotFor(late.playerId).you?.answered).toEqual(choice(0));
  });

  it('join after the game ended is game_over', () => {
    room.end();
    room.next();
    expect(room.phase).toBe('ended');
    expect(room.join('X')).toEqual({ error: 'game_over' });
  });
});

describe('host absence', () => {
  it('question still ends on its own clock, stays at reveal, hostConnected false', () => {
    room.hostConnect('host-token');
    joinOk('Rina');
    room.start();
    room.hostDisconnect();
    expect(room.snapshotFor('host').hostConnected).toBe(false);
    clock.tick(20500);
    expect(room.phase).toBe('reveal');
    clock.tick(60_000);
    expect(room.phase).toBe('reveal');
    expect(room.snapshotFor('host').hostConnected).toBe(false);
  });

  it('onEmpty fires once after 10 min without a host', () => {
    const onEmpty = vi.fn();
    room.onEmpty = onEmpty;
    room.hostConnect('host-token');
    room.hostDisconnect();
    clock.tick(10 * 60_000 - 1);
    expect(onEmpty).not.toHaveBeenCalled();
    clock.tick(1);
    clock.tick(60 * 60_000);
    expect(onEmpty).toHaveBeenCalledTimes(1);
  });

  it('host reconnect within 10 min cancels onEmpty', () => {
    const onEmpty = vi.fn();
    room.onEmpty = onEmpty;
    room.hostConnect('host-token');
    room.hostDisconnect();
    clock.tick(9 * 60_000);
    room.hostConnect('host-token');
    clock.tick(60 * 60_000);
    expect(onEmpty).not.toHaveBeenCalled();
  });

  it('onEmpty also fires when no host ever connects', () => {
    const onEmpty = vi.fn();
    room.onEmpty = onEmpty;
    clock.tick(10 * 60_000);
    expect(onEmpty).toHaveBeenCalledTimes(1);
  });
});
