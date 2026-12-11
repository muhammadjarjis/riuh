import type { ClientMessage, RoomSnapshot } from '@riuh/shared';

type Props = { snapshot: RoomSnapshot; send: (m: ClientMessage) => void };

export function LeaderboardView({ snapshot, send }: Props) {
  const { players, ranking, reveal, questionIndex, totalQuestions } = snapshot;
  const byId = new Map(players.map((p) => [p.id, p]));
  const top = ranking.slice(0, 5);
  const last = questionIndex + 1 >= totalQuestions;

  return (
    <div className="flex flex-1 flex-col gap-8">
      <h2 className="font-display text-5xl font-extrabold">Leaderboard</h2>
      <ol className="flex flex-1 flex-col justify-center gap-4">
        {top.map(({ id, rank }, i) => {
          const p = byId.get(id);
          if (!p) return null;
          const delta = reveal?.points[id] ?? 0;
          return (
            <li
              key={id}
              className="rise flex items-center gap-6 border-[3px] border-ink bg-paper px-6 py-4"
              style={{ animationDelay: `${i * 90}ms` }}
            >
              <span className="w-14 font-display text-5xl font-extrabold">{rank}</span>
              <span className="flex-1 text-3xl font-semibold">{p.nickname}</span>
              {delta > 0 && <span className="bg-accent px-2 text-2xl font-bold">+{delta}</span>}
              <span className="w-32 text-right font-display text-4xl font-extrabold tabular-nums">{p.score}</span>
            </li>
          );
        })}
      </ol>
      <button className="btn btn-accent self-end text-2xl" onClick={() => send({ type: 'host:next' })}>
        {last ? 'Final podium' : 'Next question'}
      </button>
    </div>
  );
}
