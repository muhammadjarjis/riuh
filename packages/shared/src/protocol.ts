import { z } from 'zod';
import type { MultipleChoiceQuestion } from './quiz';

const code = z.string().min(1).max(6);
const index = z.number().int().nonnegative();

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('host:hello'), code, hostToken: z.string().min(1) }),
  z.object({ type: z.literal('host:start') }),
  z.object({ type: z.literal('host:next') }),
  z.object({ type: z.literal('host:end') }),
  z.object({ type: z.literal('host:addBots'), count: z.number().int().min(3).max(8) }),
  z.object({ type: z.literal('player:join'), code, nickname: z.string().trim().min(1).max(20) }),
  z.object({ type: z.literal('player:resume'), code, playerToken: z.string().min(1) }),
  z.object({ type: z.literal('player:answer'), questionIndex: index, choice: index }),
  z.object({ type: z.literal('ping'), clientTime: z.number().finite() }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;

export const parseClientMessage = (raw: string): ClientMessage | null => {
  try {
    const result = clientMessageSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
};

export type Phase = 'lobby' | 'question' | 'reveal' | 'leaderboard' | 'podium' | 'ended';

export type PublicQuestion = Omit<MultipleChoiceQuestion, 'correctIndex'>;

export type RoomSnapshot = {
  code: string;
  phase: Phase;
  hostConnected: boolean;
  questionIndex: number;
  totalQuestions: number;
  question: PublicQuestion | null;
  endsAt: number | null;
  players: Array<{
    id: string;
    nickname: string;
    score: number;
    connected: boolean;
    isBot: boolean;
    answered: boolean;
  }>;
  reveal: { correctIndex: number; counts: number[]; points: Record<string, number> } | null;
  ranking: Array<{ id: string; rank: number }>;
  you: { playerId: string; score: number; answeredChoice: number | null } | null;
};

export type ServerMessage =
  | { type: 'joined'; playerId: string; playerToken: string }
  | { type: 'state'; snapshot: RoomSnapshot }
  | { type: 'pong'; clientTime: number; serverTime: number }
  | {
      type: 'error';
      code: 'room_not_found' | 'room_full' | 'nickname_taken' | 'bad_token' | 'not_host' | 'game_over';
      message: string;
    };
