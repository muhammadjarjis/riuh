import { createDb, type Db } from '@riuh/db';

// One pool per process: dev hot reload re-evaluates modules.
const g = globalThis as unknown as { __riuhDb?: Db };

export const getDb = (): Db => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return (g.__riuhDb ??= createDb(url));
};
