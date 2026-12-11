import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import * as schema from '@riuh/db';
import type { Db } from '@riuh/db';
import { getDb } from './db';

type Env = Record<string, string | undefined>;

export const createAuth = (env: Env, db: Db) => {
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32) {
    throw new Error('BETTER_AUTH_SECRET is required (at least 32 characters)');
  }
  const devLogin = env.AUTH_DEV_LOGIN === '1';
  if (devLogin && env.VERCEL_ENV === 'production') {
    throw new Error('AUTH_DEV_LOGIN=1 is not allowed in production');
  }
  const github =
    env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET
      ? { github: { clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET } }
      : {};
  return betterAuth({
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    emailAndPassword: { enabled: devLogin },
    socialProviders: github,
    plugins: [nextCookies()],
  });
};

// Lazy: `next build` imports route modules without a DB or secrets.
let instance: ReturnType<typeof createAuth> | undefined;
export const getAuth = () => (instance ??= createAuth(process.env, getDb()));
