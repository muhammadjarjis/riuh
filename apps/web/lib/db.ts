import { createDb, type Db } from '@riuh/db';

// One pool per process: dev hot reload re-evaluates modules.
const g = globalThis as unknown as { __riuhDb?: Db };

export const getDb = (): Db => (g.__riuhDb ??= createDb(process.env.DATABASE_URL!));
