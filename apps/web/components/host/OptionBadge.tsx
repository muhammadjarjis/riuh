export const LETTERS = ['A', 'B', 'C', 'D'];

/** Letter on a patterned tile so options are told apart without colour. */
export function OptionBadge({ index }: { index: number }) {
  return (
    <span className={`pat-${index % 4} grid size-16 shrink-0 place-items-center border-[3px] border-ink`}>
      <span className="grid size-10 place-items-center border-2 border-ink bg-paper font-display text-2xl font-extrabold">
        {LETTERS[index]}
      </span>
    </span>
  );
}
