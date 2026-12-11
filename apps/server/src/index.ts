import { fileURLToPath } from 'node:url';
import { startServer } from './transport';

export { startServer };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 8787);
  startServer({ port }).then((s) => console.log(`riuh server listening on ${s.url}`));
}
