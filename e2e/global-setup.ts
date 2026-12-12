import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';

const ADMIN_URL = 'postgres://localhost:5432/postgres';
const E2E_URL = 'postgres://localhost:5432/riuh_e2e';
const TABLES = ['ai_generations', 'answers', 'game_players', 'games', 'questions', 'quizzes', 'session', 'account', 'verification', '"user"'];

// Creates riuh_e2e if missing, migrates it and empties every table so each run starts clean.
export default async function globalSetup() {
  const admin = postgres(ADMIN_URL, { max: 1 });
  try {
    const found = await admin`SELECT 1 FROM pg_database WHERE datname = 'riuh_e2e'`;
    if (found.length === 0) await admin.unsafe('CREATE DATABASE riuh_e2e');
  } finally {
    await admin.end();
  }

  const sql = postgres(E2E_URL, { max: 1 });
  try {
    await migrate(drizzle(sql), { migrationsFolder: resolve('packages/db/drizzle') });
    await sql.unsafe(`TRUNCATE ${TABLES.join(', ')} CASCADE`);
  } finally {
    await sql.end();
  }
}
