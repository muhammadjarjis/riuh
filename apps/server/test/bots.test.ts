import { beforeEach, describe, expect, it } from 'vitest';
import { demoQuiz, type ServerMessage } from '@riuh/shared';
import { Room } from '../src/room';
import { scheduleBotAnswers } from '../src/bots';
import { asChoice, choice, correctOf, createFakeClock, type FakeClock } from './fake-clock';

let clock: FakeClock;
let sent: Array<{ to: string; msg: ServerMessage }>;
let room: Room;

beforeEach(() => {
  clock = createFakeClock();
  sent = [];
  room = new Room('ABC123', 'host-token', demoQuiz, { clock, random: () => 0, send: (to, msg) => sent.push({ to, msg }) });
});

describe('bots', () => {
  it('addBots(5) adds 5 bots; random=0 answers all correctly at +1000ms', () => {
    room.addBots(5);
    const bots = room.snapshotFor('host').players;
    expect(bots).toHaveLength(5);
    expect(bots.every((p) => p.isBot && p.connected)).toBe(true);
    expect(new Set(bots.map((p) => p.nickname)).size).toBe(5);
    room.start();
    clock.tick(999);
    expect(room.snapshotFor('host').players.some((p) => p.answered)).toBe(false);
    clock.tick(1);
    const snap = room.snapshotFor('host');
    expect(snap.phase).toBe('reveal'); // all connected answered
    expect(asChoice(snap.reveal).counts[asChoice(snap.reveal).correctIndex]).toBe(5);
    expect(snap.reveal?.points[snap.players[0].id]).toBe(975);
  });

  it('addBots stops at the 50-player cap and never sends to bots', () => {
    for (let i = 0; i < 48; i++) room.join(`h${i}`);
    room.addBots(5);
    expect(room.snapshotFor('host').players).toHaveLength(50);
    expect(sent.some((s) => s.to === 'p49' || s.to === 'p50')).toBe(false);
    expect(room.join('extra')).toEqual({ error: 'room_full' });
  });

  it('bot names avoid human names and repeat with suffix', () => {
    room.join('bot kancil');
    room.addBots(9);
    const names = room.snapshotFor('host').players.map((p) => p.nickname.toLowerCase());
    expect(new Set(names).size).toBe(10);
    expect(names.filter((n) => n.endsWith(' 2')).length).toBeGreaterThan(0);
  });

  it('bot added mid-question answers; bots cancelled when question ends early', () => {
    const h = room.join('Rina');
    if ('error' in h) throw new Error();
    room.start();
    clock.tick(2000);
    room.addBots(1);
    clock.tick(1000);
    expect(room.snapshotFor('host').players.find((p) => p.isBot)?.answered).toBe(true);
    room.answer(h.playerId, 0, choice(1));
    expect(room.phase).toBe('reveal');
    room.next();
    room.next(); // question 2: bot timers from question 1 must not leak
    expect(room.snapshotFor('host').questionIndex).toBe(1);
  });

  it('wrong answers pick a wrong option when random >= 0.6', () => {
    const answers: unknown[] = [];
    const seq = [0, 0.9, 0.5];
    let i = 0;
    scheduleBotAnswers([{ id: 'b' }], demoQuiz.questions[0], null, { clock, random: () => seq[i++] }, (_id, v) => answers.push(v));
    clock.tick(1000);
    expect(answers).toHaveLength(1);
    expect(answers[0]).not.toEqual(choice(correctOf(demoQuiz.questions[0])));
  });
});
