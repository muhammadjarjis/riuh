import { OptionBadge } from '@/components/host/OptionBadge';

export function ChoiceAnswer({
  options,
  chosen,
  disabled,
  onAnswer,
}: {
  options: string[];
  chosen: number | null;
  disabled: boolean;
  onAnswer: (index: number) => void;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {options.map((opt, i) => (
        <li key={i}>
          <button
            className={`btn flex min-h-20 w-full items-center gap-4 !p-2 text-left text-lg ${chosen === i ? 'btn-accent' : ''}`}
            disabled={disabled}
            aria-pressed={chosen === i}
            onClick={() => onAnswer(i)}
          >
            <OptionBadge index={i} />
            <span className="flex-1">{opt}</span>
            {chosen === i && <span className="px-2 font-display text-2xl font-extrabold" aria-hidden>✓</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
