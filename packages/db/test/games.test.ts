import { beforeEach, describe, expect, it } from 'vitest';
import { demoQuiz } from '@riuh/shared';
import { answers, createQuiz, deleteQuiz, getGame, getQuiz, listGames, saveFinishedGame, updateQuiz, type FinishedGameInput, user, games, type Db } from '../src/index';
import { createTestDb } from './helpers';

let db: Db;
let quizId: string;
beforeEach(async () => {
  db = await createTestDb();
  await db.insert(user).values([
    { id: 'u1', name: 'u1', email: 'u1@x.test' },
    { id: 'u2', name: 'u2', email: 'u2@x.test' },
  ]);
  quizId = await createQuiz(db, 'u1', demoQuiz);
});

const q0 = demoQuiz.questions[0] as Extract<(typeof demoQuiz.questions)[number], { type: 'multiple_choice' }>;
const result: FinishedGameInput['result'] = {
  startedAt: 1_000_000,
  endedAt: 1_090_000,
  questionsPlayed: 2,
  players: [
    { id: 'p1', nickname: 'Rina', score: 500, totalAnswerMs: 9000 },
    { id: 'p2', nickname: 'Budi', score: 500, totalAnswerMs: 4000 },
    { id: 'p3', nickname: 'Sari', score: 900, totalAnswerMs: 7000 },
    { id: 'p4', nickname: 'Idle', score: 0, totalAnswerMs: 0 },
  ],
  answers: [
    { questionIndex: 0, playerId: 'p1', value: { kind: 'choice', index: (q0.correctIndex + 1) % 4 }, receivedAt: 1_003_000, points: 0 },
    { questionIndex: 0, playerId: 'p3', value: { kind: 'choice', index: q0.correctIndex }, receivedAt: 1_002_000, points: 900 },
    { questionIndex: 1, playerId: 'p2', value: { kind: 'choice', index: 0 }, receivedAt: 1_050_000, points: 500 },
  ],
};
const save = () => saveFinishedGame(db, { hostId: 'u1', quizId, quiz: demoQuiz, result });

describe('games', () => {
  it('saves with null quizId when the quiz was deleted mid-game', async () => {
    await deleteQuiz(db, 'u1', quizId);
    const g = (await getGame(db, 'u1', await save()))!;
    expect(g.quiz.title).toBe(demoQuiz.title);
    expect((await db.select().from(games))[0].quizId).toBeNull();
  });

  it('saves and reads ranked players, counts and dates', async () => {
    const g = (await getGame(db, 'u1', await save()))!;
    expect(g.players.map((p) => [p.nickname, p.rank])).toEqual([['Sari', 1], ['Budi', 2], ['Rina', 2], ['Idle', 4]]);
    expect(g.questionsPlayed).toBe(2);
    expect(g.startedAt).toEqual(new Date(1_000_000));
    expect(g.endedAt).toEqual(new Date(1_090_000));
    expect(g.perQuestion).toHaveLength(2);
    const [pq0, pq1] = g.perQuestion as Extract<(typeof g.perQuestion)[number], { kind: 'choice' }>[];
    expect(pq0.counts).toHaveLength(q0.options.length);
    expect(pq0.counts[(q0.correctIndex + 1) % 4]).toBe(1);
    expect(pq0.counts[q0.correctIndex]).toBe(1);
    expect(pq1.counts[0]).toBe(1);
  });

  it('builds per-type reveals and normalizes legacy choice rows', async () => {
    const pl = (id: string) => ({ id, nickname: id, score: 0, totalAnswerMs: 0 });
    const at = { receivedAt: 1_000_000, points: 0 };
    const id = await saveFinishedGame(db, {
      hostId: 'u1', quizId, quiz: demoQuiz,
      result: {
        startedAt: 1, endedAt: 2, questionsPlayed: 5, players: [pl('p1')],
        answers: [
          { questionIndex: 2, playerId: 'p1', value: { kind: 'number', value: 40 }, ...at },
          { questionIndex: 3, playerId: 'p1', value: { kind: 'pin', lat: -6, lng: 107 }, ...at },
          { questionIndex: 4, playerId: 'p1', value: { kind: 'order', order: [0, 1, 3, 2] }, ...at },
        ],
      },
    });
    // legacy row and an unknown shape on question 0
    const [gp] = await db.select().from((await import('../src/index')).gamePlayers);
    await db.insert(answers).values([
      { gameId: id, questionIndex: 0, gamePlayerId: gp.id, value: { choice: 1 }, receivedAt: new Date(), points: 0 },
      { gameId: id, questionIndex: 0, gamePlayerId: gp.id, value: { weird: true }, receivedAt: new Date(), points: 0 },
    ]);
    const g = (await getGame(db, 'u1', id))!;
    const pq = g.perQuestion;
    const q0 = pq[0] as { counts: number[] };
    expect(g.answeredPerQuestion[0]).toBe(q0.counts.reduce((a, b) => a + b, 0)); // unparseable row not counted
    expect(pq[0]).toMatchObject({ kind: 'choice', counts: [0, 1, 0, 0] });
    expect(pq[2]).toEqual({ kind: 'number', answer: 38, guesses: [40] });
    expect(pq[3]).toMatchObject({ kind: 'pin', pins: [{ lat: -6, lng: 107 }] });
    expect(pq[4]).toEqual({ kind: 'order', items: ['Sumatra', 'Java', 'Bali', 'Lombok'], correctAtPosition: [1, 1, 0, 0] });
  });

  it('counts stored answers per played question', async () => {
    const id = await saveFinishedGame(db, {
      hostId: 'u1', quizId, quiz: demoQuiz,
      result: { ...result, answers: result.answers.slice(0, 2) },
    });
    expect((await getGame(db, 'u1', id))!.answeredPerQuestion).toEqual([2, 0]);
  });

  it('keeps the quiz snapshot after the quiz is edited', async () => {
    const id = await save();
    await updateQuiz(db, 'u1', quizId, { title: 'Changed', questions: [demoQuiz.questions[0]] });
    expect((await getGame(db, 'u1', id))!.quiz).toEqual(demoQuiz);
    expect((await getQuiz(db, 'u1', quizId))!.title).toBe('Changed');
  });

  it('returns null for another host', async () => {
    expect(await getGame(db, 'u2', await save())).toBeNull();
  });

  it('survives quiz deletion with quizId null', async () => {
    const id = await save();
    await deleteQuiz(db, 'u1', quizId);
    expect((await getGame(db, 'u1', id))!.players).toHaveLength(4);
    expect((await db.select().from(games))[0].quizId).toBeNull();
  });

  it('lists newest first with title and player count', async () => {
    await save();
    await saveFinishedGame(db, { hostId: 'u1', quizId, quiz: demoQuiz, result: { ...result, endedAt: 2_000_000, players: result.players.slice(0, 1), answers: [] } });
    const list = await listGames(db, 'u1');
    expect(list.map((g) => g.playerCount)).toEqual([1, 4]);
    expect(list[0].title).toBe(demoQuiz.title);
    expect(await listGames(db, 'u2')).toEqual([]);
  });
});
