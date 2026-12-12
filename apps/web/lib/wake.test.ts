import { describe, expect, it } from 'vitest';
import { wake } from './wake';

describe('wake', () => {
  it('is 200 when the game server answers', async () => {
    const res = await wake(async () => new Response('{"ok":true}'));
    expect(res.status).toBe(200);
  });
  it('is 503 when the game server is down or asleep', async () => {
    expect((await wake(async () => new Response('', { status: 502 }))).status).toBe(503);
    expect((await wake(async () => { throw new Error('ECONNREFUSED'); })).status).toBe(503);
  });
});
