/** Bar widths in percent, relative to the largest count; all zeros when nobody answered. */
export const barPercents = (counts: number[]): number[] => {
  const max = Math.max(0, ...counts);
  return counts.map((c) => (max === 0 ? 0 : (c / max) * 100));
};
