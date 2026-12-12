import { drizzle } from 'drizzle-orm/postgres-js';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import postgres from 'postgres';
import * as schema from './schema';

// Both postgres.js and PGlite drivers satisfy this base type.
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// prepare: false because Neon's pooled URL runs PgBouncer in transaction mode.
export const createDb = (url: string): Db => drizzle(postgres(url, { prepare: false }), { schema });
