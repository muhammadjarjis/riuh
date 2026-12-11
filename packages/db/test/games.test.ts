import { beforeEach, describe, expect, it } from 'vitest';
import { demoQuiz } from '@riuh/shared';
import { createQuiz, deleteQuiz, getGame, getQuiz, listGames, saveFinishedGame, updateQuiz, type FinishedGameInput, user, games, type Db } from '../src/index';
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
    expect(g.perQuestion[0].counts).toHaveLength(q0.options.length);
    expect(g.perQuestion[0].counts[(q0.correctIndex + 1) % 4]).toBe(1);
    expect(g.perQuestion[0].counts[q0.correctIndex]).toBe(1);
    expect(g.perQuestion[1].counts[0]).toBe(1);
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
