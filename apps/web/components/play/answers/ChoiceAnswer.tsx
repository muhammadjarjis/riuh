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
            {opt}
          </button>
        </li>
      ))}
    </ul>
  );
}
