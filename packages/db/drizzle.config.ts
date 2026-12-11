import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// process.loadEnvFile never overrides variables already set in process.env.
const envFile = new URL('../../.env', import.meta.url);
if (existsSync(envFile)) process.loadEnvFile(envFile);

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
