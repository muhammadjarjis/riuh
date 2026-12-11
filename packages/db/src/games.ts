import { and, count, desc, eq } from 'drizzle-orm';
import { answerValueSchema, buildReveal, rankPlayers, type AnswerValue, type Quiz, type RevealPayload } from '@riuh/shared';
import type { Db } from './client';
import { answers, gamePlayers, games, quizzes } from './schema';

export type FinishedGameInput = {
  hostId: string;
  quizId: string;
  quiz: Quiz;
  result: {
    startedAt: number;
    endedAt: number;
    questionsPlayed: number;
    players: Array<{ id: string; nickname: string; score: number; totalAnswerMs: number }>;
    answers: Array<{ questionIndex: number; playerId: string; value: AnswerValue; receivedAt: number; points: number }>;
  };
};

export const saveFinishedGame = (db: Db, { hostId, quizId, quiz, result }: FinishedGameInput): Promise<string> =>
  db.transaction(async (tx) => {
    // the host may have deleted the quiz mid-game: keep the game, drop the link
    const [live] = await tx.select({ id: quizzes.id }).from(quizzes).where(and(eq(quizzes.id, quizId), eq(quizzes.ownerId, hostId)));
    const [game] = await tx
      .insert(games)
      .values({
        hostId,
        quizId: live?.id ?? null,
        quiz,
        questionsPlayed: result.questionsPlayed,
        startedAt: new Date(result.startedAt),
        endedAt: new Date(result.endedAt),
      })
      .returning({ id: games.id });
    const ranks = new Map(
      rankPlayers(result.players.map((p) => ({ id: p.id, score: p.score, totalAnswerMs: p.totalAnswerMs }))).map((p) => [p.id, p.rank]),
    );
    const ids = new Map<string, string>();
    if (result.players.length > 0) {
      const rows = await tx
        .insert(gamePlayers)
        .values(
          result.players.map((p) => ({
            gameId: game.id,
            nickname: p.nickname,
            finalScore: p.score,
            rank: ranks.get(p.id)!,
            totalAnswerMs: p.totalAnswerMs,
          })),
        )
        .returning({ id: gamePlayers.id });
      // insert ... returning preserves values order
      result.players.forEach((p, i) => ids.set(p.id, rows[i].id));
    }
    const answerRows = result.answers.flatMap((a) =>
      ids.has(a.playerId)
        ? [
            {
              gameId: game.id,
              questionIndex: a.questionIndex,
              gamePlayerId: ids.get(a.playerId)!,
              value: a.value,
              receivedAt: new Date(a.receivedAt),
              points: a.points,
            },
          ]
        : [],
    );
    if (answerRows.length > 0) await tx.insert(answers).values(answerRows);
    return game.id;
  });

// step-2 rows are `{ choice: n }`; unknown shapes are skipped
const toAnswerValue = (raw: unknown): AnswerValue[] => {
  const legacy = raw as { choice?: unknown } | null;
  const parsed = answerValueSchema.safeParse(
    typeof legacy?.choice === 'number' ? { kind: 'choice', index: legacy.choice } : raw,
  );
  return parsed.success ? [parsed.data] : [];
};

export const getGame = async (db: Db, hostId: string, gameId: string) => {
  const [game] = await db
    .select()
    .from(games)
    .where(and(eq(games.id, gameId), eq(games.hostId, hostId)));
  if (!game) return null;
  const players = await db.select().from(gamePlayers).where(eq(gamePlayers.gameId, gameId));
  const rows = await db.select().from(answers).where(eq(answers.gameId, gameId));
  const perQuestion: RevealPayload[] = game.quiz.questions.slice(0, game.questionsPlayed).map((q, i) =>
    buildReveal(q, rows.flatMap((a) => (a.questionIndex === i ? toAnswerValue(a.value) : []))),
  );
  return {
    id: game.id,
    quiz: game.quiz,
    startedAt: game.startedAt,
    endedAt: game.endedAt,
    questionsPlayed: game.questionsPlayed,
    players: players
      .map((p) => ({ id: p.id, nickname: p.nickname, score: p.finalScore, rank: p.rank, totalAnswerMs: p.totalAnswerMs }))
      .sort((a, b) => a.rank - b.rank || a.totalAnswerMs - b.totalAnswerMs),
    perQuestion,
    /** Stored answers per played question (the M in "N of M" for order questions). */
    answeredPerQuestion: perQuestion.map((_, i) => rows.filter((a) => a.questionIndex === i && toAnswerValue(a.value).length > 0).length),
  };
};

export const listGames = (db: Db, hostId: string) =>
  db
    .select({ id: games.id, title: games.quiz, playerCount: count(gamePlayers.id), endedAt: games.endedAt })
    .from(games)
    .leftJoin(gamePlayers, eq(gamePlayers.gameId, games.id))
    .where(eq(games.hostId, hostId))
    .groupBy(games.id)
    .orderBy(desc(games.endedAt))
    .then((r) => r.map(({ title, ...g }) => ({ ...g, title: title.title })));
