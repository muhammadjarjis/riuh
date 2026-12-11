import { z } from 'zod';


const code = z.string().min(1).max(6);
const index = z.number().int().nonnegative();

export const answerValueSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('choice'), index }),
  z.object({ kind: z.literal('number'), value: z.number().finite() }),
  z.object({
    kind: z.literal('pin'),
    lat: z.number().finite().min(-90).max(90),
    lng: z.number().finite().min(-180).max(180),
  }),
  z.object({ kind: z.literal('order'), order: z.array(index).min(3).max(6) }),
]);

export type AnswerValue = z.infer<typeof answerValueSchema>;

export type RevealPayload =
  | { kind: 'choice'; correctIndex: number; counts: number[] }
  | { kind: 'number'; answer: number; guesses: number[] }
  | {
      kind: 'pin';
      lat: number;
      lng: number;
      fullRadiusKm: number;
      maxDistanceKm: number;
      pins: Array<{ lat: number; lng: number }>;
    }
  | { kind: 'order'; items: string[]; correctAtPosition: number[] };

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('host:hello'), code, hostToken: z.string().min(1) }),
  z.object({ type: z.literal('host:start') }),
  z.object({ type: z.literal('host:next') }),
  z.object({ type: z.literal('host:end') }),
  z.object({ type: z.literal('host:addBots'), count: z.number().int().min(3).max(8) }),
  z.object({ type: z.literal('player:join'), code, nickname: z.string().trim().min(1).max(20) }),
  z.object({ type: z.literal('player:resume'), code, playerToken: z.string().min(1) }),
  z.object({ type: z.literal('player:answer'), questionIndex: index, answer: answerValueSchema }),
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

export type PublicQuestion =
  | { type: 'multiple_choice'; prompt: string; options: string[]; timeLimitMs: number }
  | { type: 'number'; prompt: string; min: number; max: number; unit?: string; timeLimitMs: number }
  | { type: 'map'; prompt: string; timeLimitMs: number }
  | { type: 'order'; prompt: string; items: string[]; timeLimitMs: number }; // items: displayed (shuffled) order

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
  reveal: (RevealPayload & { points: Record<string, number> }) | null;
  ranking: Array<{ id: string; rank: number }>;
  you: { playerId: string; score: number; answered: AnswerValue | null } | null;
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
