/** Ranking is already ordered (score, then total answer time); the podium takes positions, not rank numbers, so ties still fill all slots. */
export const podiumSlots = <T>(ranking: T[]): T[] => ranking.slice(0, 3);
