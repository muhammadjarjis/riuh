import { fileURLToPath } from 'node:url';
import { createDb } from '@riuh/db';
import { startServer } from './transport';

export { startServer };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8787);
  const roomSecret = process.env.ROOM_SECRET;
  if (roomSecret !== undefined && roomSecret.length < 32) {
    console.error('ROOM_SECRET must be at least 32 characters');
    process.exit(1);
  }
  const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : undefined;
  if (process.env.DATABASE_URL && !roomSecret) console.warn('DATABASE_URL is set but ROOM_SECRET is missing: hosting saved quizzes is disabled');
  startServer({ port, db, roomSecret }).then((s) => console.log(`riuh server listening on ${s.url}`));
}
