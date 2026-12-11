type Player = { id: string; nickname: string; score: number; rank: number };

export function Ranking({ players }: { players: Player[] }) {
  if (players.length === 0) return <p className="text-xl text-ink-soft">No players joined.</p>;
  return (
    <ol className="flex flex-col gap-2">
      {players.map((p) => (
        <li key={p.id} className="flex items-center gap-4 border-[3px] border-ink bg-paper px-4 py-2">
          <span className="w-10 font-display text-3xl font-extrabold tabular-nums">{p.rank}</span>
          <span className="flex-1 truncate text-xl font-semibold">{p.nickname}</span>
          <span className="font-display text-2xl font-extrabold tabular-nums">{p.score}</span>
        </li>
      ))}
    </ol>
  );
}
