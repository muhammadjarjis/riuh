import type { ClientMessage, RoomSnapshot } from '@riuh/shared';
import { podiumSlots } from '../../lib/podium';

type Props = { snapshot: RoomSnapshot; send: (m: ClientMessage) => void };

// Display order: 2nd, 1st, 3rd; stand heights by rank.
const SLOTS = [
  { place: 2, height: 'h-44', delay: 300 },
  { place: 1, height: 'h-64', delay: 600 },
  { place: 3, height: 'h-32', delay: 0 },
];

export function PodiumView({ snapshot, send }: Props) {
  const top = podiumSlots(snapshot.ranking);
  const byId = new Map(snapshot.players.map((p) => [p.id, p]));
  return (
    <div className="flex flex-1 flex-col gap-8">
      <h2 className="font-display text-5xl font-extrabold">Podium</h2>
      <div className="flex flex-1 items-end justify-center gap-4">
        {SLOTS.map(({ place, height, delay }) => {
          const entry = top[place - 1];
          const p = entry && byId.get(entry.id);
          if (!p) return <div key={place} className="w-64" />;
          const rank = entry.rank;
          return (
            <div key={place} className="rise flex w-64 flex-col items-center" style={{ animationDelay: `${delay}ms` }}>
              <p className="mb-2 text-center text-3xl font-bold">{p.nickname}</p>
              <p className="mb-2 font-display text-2xl font-extrabold tabular-nums">{p.score}</p>
              <div className={`${height} grid w-full place-items-center border-[3px] border-ink ${place === 1 ? 'bg-accent' : 'bg-paper-deep'}`}>
                <span className="font-display text-7xl font-extrabold">{rank}</span>
              </div>
            </div>
          );
        })}
      </div>
      <button className="btn btn-accent self-end text-2xl" onClick={() => send({ type: 'host:next' })}>
        Finish
      </button>
    </div>
  );
}
