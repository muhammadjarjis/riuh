export const computeOffset = (clientSend: number, serverTime: number, clientReceive: number): number =>
  serverTime - (clientSend + clientReceive) / 2;

export const remainingMs = (endsAt: number, clientNow: number, offset: number): number =>
  Math.max(0, endsAt - (clientNow + offset));
