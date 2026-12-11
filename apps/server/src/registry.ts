import { randomInt, randomUUID } from 'node:crypto';
import { Room } from './room';
import type { Clock, GameResult } from './room';
import type { Quiz, ServerMessage } from '@riuh/shared';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** A live socket as the room sees it: recipient 'host' or a playerId. */
export type Conn = { send(msg: ServerMessage): void; close(code?: number, reason?: string): void };

export type SaveGame = (owner: { userId: string; quizId: string }, quiz: Quiz, result: GameResult) => Promise<void>;

export const createRegistry = (deps: { clock: Clock; random: () => number; saveGame?: SaveGame }) => {
  const rooms = new Map<string, Room>();
  const conns = new Map<string, Map<string, Conn>>();

  const newCode = (): string => {
    for (;;) {
      const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
      if (!rooms.has(code)) return code;
    }
  };

  return {
    create(quiz: Quiz, owner?: { userId: string; quizId: string }): { code: string; hostToken: string } {
      const code = newCode();
      const hostToken = randomUUID();
      const roomConns = new Map<string, Conn>();
      const room = new Room(code, hostToken, quiz, {
        clock: deps.clock,
        random: deps.random,
        send: (recipient, msg) => roomConns.get(recipient)?.send(msg),
      });
      room.onEmpty = () => {
        conns.get(code)?.forEach((c) => c.close()); // clients reconnect and learn room_not_found
        rooms.delete(code);
        conns.delete(code);
      };
      const { saveGame } = deps;
      if (owner && saveGame) {
        room.onFinished = (result) => {
          (async () => saveGame(owner, quiz, result))().catch((err) => console.error('saveGame failed', err));
        };
      }
      rooms.set(code, room);
      conns.set(code, roomConns);
      return { code, hostToken };
    },
    get: (code: string): Room | undefined => rooms.get(code),
    /** Recipient -> socket for one room. */
    connections: (code: string): Map<string, Conn> | undefined => conns.get(code),
  };
};
