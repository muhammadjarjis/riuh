import { and, count, eq, gte, sql } from 'drizzle-orm';
import type { Db } from './client';
import { aiGenerations } from './schema';

export type GenerationLimits = { perUser: number; global: number };
export type ReserveResult = { ok: true } | { ok: false; reason: 'user_limit' | 'global_limit' };

// fixed key: serializes all reservations (count-then-insert) across connections
const LOCK_KEY = 4_242_004_242;

export const reserveGeneration = (
  db: Db,
  userId: string,
  limits: GenerationLimits = { perUser: 10, global: 100 },
  now: Date = new Date(),
): Promise<ReserveResult> =>
  db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${LOCK_KEY})`);
    const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const [total] = await tx.select({ n: count() }).from(aiGenerations).where(gte(aiGenerations.createdAt, midnight));
    if ((total?.n ?? 0) >= limits.global) return { ok: false, reason: 'global_limit' } as const;
    const [mine] = await tx
      .select({ n: count() })
      .from(aiGenerations)
      .where(and(eq(aiGenerations.userId, userId), gte(aiGenerations.createdAt, midnight)));
    if ((mine?.n ?? 0) >= limits.perUser) return { ok: false, reason: 'user_limit' } as const;
    await tx.insert(aiGenerations).values({ userId, createdAt: now });
    return { ok: true } as const;
  });
