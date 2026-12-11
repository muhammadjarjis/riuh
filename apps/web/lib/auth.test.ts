import { describe, expect, it } from 'vitest';
import type { Db } from '@riuh/db';
import { createAuth } from './auth';

const base = { BETTER_AUTH_SECRET: 'x'.repeat(40), BETTER_AUTH_URL: 'http://localhost:3000' };
const db = {} as Db;

describe('createAuth', () => {
  it('requires a BETTER_AUTH_SECRET of at least 32 chars', () => {
    expect(() => createAuth({}, db)).toThrow('BETTER_AUTH_SECRET is required');
    expect(() => createAuth({ BETTER_AUTH_SECRET: 'short' }, db)).toThrow('BETTER_AUTH_SECRET is required');
  });
  it('throws when dev login is on in production', () => {
    expect(() => createAuth({ ...base, AUTH_DEV_LOGIN: '1', VERCEL_ENV: 'production' }, db)).toThrow();
  });
  it('disables email/password without AUTH_DEV_LOGIN', () => {
    expect(createAuth(base, db).options.emailAndPassword?.enabled).toBe(false);
  });
  it('enables email/password with AUTH_DEV_LOGIN=1', () => {
    expect(createAuth({ ...base, AUTH_DEV_LOGIN: '1' }, db).options.emailAndPassword?.enabled).toBe(true);
  });
});
