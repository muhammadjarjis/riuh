import type { ClientMessage, RoomSnapshot } from '@riuh/shared';
import { ChoiceReveal } from './reveal/ChoiceReveal';
import { MapReveal } from './reveal/MapReveal';
import { NumberReveal } from './reveal/NumberReveal';
import { OrderReveal } from './reveal/OrderReveal';

type Props = { snapshot: RoomSnapshot; send: (m: ClientMessage) => void };

export function RevealView({ snapshot, send }: Props) {
  const { question, reveal } = snapshot;
  if (!question || !reveal) return null;
  // The reveal kind always matches the question type; checking both narrows the types.
  const body =
    question.type === 'multiple_choice' && reveal.kind === 'choice' ? (
      <ChoiceReveal options={question.options} reveal={reveal} />
    ) : question.type === 'number' && reveal.kind === 'number' ? (
      <NumberReveal min={question.min} max={question.max} unit={question.unit} reveal={reveal} />
    ) : question.type === 'map' && reveal.kind === 'pin' ? (
      <MapReveal reveal={reveal} />
    ) : question.type === 'order' && reveal.kind === 'order' ? (
      // M = players (bots included) who answered, from the snapshot; unanswered players are not in the denominator.
      <OrderReveal reveal={reveal} answered={snapshot.players.filter((p) => p.answered).length} />
    ) : null;

  return (
    <div className="flex flex-1 flex-col gap-8">
      <h2 className="font-display text-[clamp(2rem,4vw,3.5rem)] font-extrabold leading-tight">{question.prompt}</h2>
      {body}
      <button className="btn btn-accent self-end text-2xl" onClick={() => send({ type: 'host:next' })}>
        Show leaderboard
      </button>
    </div>
  );
}
