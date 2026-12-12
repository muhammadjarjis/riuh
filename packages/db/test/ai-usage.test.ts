import { beforeEach, describe, expect, it } from 'vitest';
import { reserveGeneration, user, type Db } from '../src/index';
import { createTestDb } from './helpers';

const now = new Date(Date.UTC(2026, 11, 12, 15, 0, 0));
const yesterday = new Date(Date.UTC(2026, 11, 11, 23, 59, 59));
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await db.insert(user).values(Array.from({ length: 12 }, (_, i) => ({ id: `u${i}`, name: `u${i}`, email: `u${i}@x.test` })));
});

describe('reserveGeneration', () => {
  it('allows 10 per user then user_limit; other user still passes', async () => {
    for (let i = 0; i < 10; i++) expect(await reserveGeneration(db, 'u0', undefined, now)).toEqual({ ok: true });
    expect(await reserveGeneration(db, 'u0', undefined, now)).toEqual({ ok: false, reason: 'user_limit' });
    expect(await reserveGeneration(db, 'u1', undefined, now)).toEqual({ ok: true });
  });

  it('enforces 100 globally across users', async () => {
    for (let i = 0; i < 10; i++) for (let u = 0; u < 10; u++) expect((await reserveGeneration(db, `u${u}`, undefined, now)).ok).toBe(true);
    expect(await reserveGeneration(db, 'u10', undefined, now)).toEqual({ ok: false, reason: 'global_limit' });
  });

  it("ignores yesterday's rows", async () => {
    for (let i = 0; i < 10; i++) await reserveGeneration(db, 'u0', undefined, yesterday);
    expect(await reserveGeneration(db, 'u0', undefined, now)).toEqual({ ok: true });
  });

  it('two concurrent calls at 9 of 10: exactly one ok', async () => {
    for (let i = 0; i < 9; i++) await reserveGeneration(db, 'u0', undefined, now);
    const res = await Promise.all([reserveGeneration(db, 'u0', undefined, now), reserveGeneration(db, 'u0', undefined, now)]);
    expect(res.filter((r) => r.ok)).toHaveLength(1);
    expect(res.find((r) => !r.ok)).toEqual({ ok: false, reason: 'user_limit' });
  });
});
