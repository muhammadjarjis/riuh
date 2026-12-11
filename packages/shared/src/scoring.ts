export const scoreMultipleChoice = (correct: boolean, elapsedMs: number, timeLimitMs: number): number => {
  if (!correct) return 0;
  const fraction = Math.min(Math.max(elapsedMs, 0), timeLimitMs) / timeLimitMs;
  return Math.round(1000 - 500 * fraction);
};

export type RankInput = { id: string; score: number; totalAnswerMs: number };

export const rankPlayers = (players: RankInput[]): Array<RankInput & { rank: number }> => {
  const sorted = [...players].sort((a, b) => b.score - a.score || a.totalAnswerMs - b.totalAnswerMs);
  let rank = 0;
  return sorted.map((p, i) => {
    if (i === 0 || p.score !== sorted[i - 1].score) rank = i + 1;
    return { ...p, rank };
  });
};
