/** Swap the item at `position` with its neighbour. Out-of-range moves return the input unchanged. */
export const moveItem = (order: number[], position: number, delta: -1 | 1): number[] => {
  const to = position + delta;
  if (position < 0 || position >= order.length || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[position], next[to]] = [next[to], next[position]];
  return next;
};

export const identityOrder = (length: number): number[] => Array.from({ length }, (_, i) => i);
