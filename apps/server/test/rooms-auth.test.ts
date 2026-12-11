import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { sign } from 'hono/jwt';
import { createQuiz, games, user, type Db } from '@riuh/db';
import { createTestDb } from '@riuh/db/test-helpers';
import { startServer } from '../src/transport';

const SECRET = 's'.repeat(32);
const quizInput = {
  title: 'Saved quiz',
  questions: [1, 2, 3].map((n) => ({
    type: 'multiple_choice' as const,
    prompt: `Q${n}`,
    options: ['a', 'b'],
    correctIndex: 0,
    timeLimitMs: 10000,
  })),
};

let db: Db;
let server: Awaited<ReturnType<typeof startServer>>;
let quizId: string;
const sockets: WebSocket[] = [];
const now = () => Math.floor(Date.now() / 1000);
const token = (claims: object, secret = SECRET) => sign({ sub: 'u1', quizId, exp: now() + 60, ...claims }, secret, 'HS256');
const post = (auth?: string) => fetch(server.url + '/rooms', { method: 'POST', headers: auth ? { Authorization: auth } : {} });

beforeEach(async () => {
  db = await createTestDb();
  await db.insert(user).values([
    { id: 'u1', name: 'u1', email: 'u1@x.test' },
    { id: 'u2', name: 'u2', email: 'u2@x.test' },
  ]);
  quizId = await createQuiz(db, 'u1', quizInput);
  server = await startServer({ port: 0, db, roomSecret: SECRET });
});
afterEach(async () => {
  sockets.forEach((s) => s.terminate());
  sockets.length = 0;
  await server.close();
});

const ws = async () => {
  const s = new WebSocket(server.url.replace('http', 'ws') + '/ws');
  sockets.push(s);
  const inbox: any[] = [];
  const waiters: Array<[(m: any) => boolean, (m: any) => void]> = [];
  s.on('message', (d) => {
    const m = JSON.parse(String(d));
    inbox.push(m);
    const i = waiters.findIndex(([p]) => p(m));
    if (i >= 0) waiters.splice(i, 1)[0][1](m);
  });
  await new Promise((r) => s.on('open', r));
  return {
    send: (m: object) => s.send(JSON.stringify(m)),
    next: (p: (m: any) => boolean) => {
      const hit = inbox.find(p);
      return hit ? Promise.resolve(hit) : new Promise<any>((r) => waiters.push([p, r]));
    },
  };
};
const phase = (p: string) => (m: any) => m.type === 'state' && m.snapshot.phase === p;

describe('POST /rooms auth', () => {
  it('valid token creates a room for the saved quiz (3 questions, not the demo 6)', async () => {
    const res = await post(`bearer ${await token({})}`); // scheme is case-insensitive
    expect(res.status).toBe(201);
    const { code, hostToken } = await res.json();
    const host = await ws();
    host.send({ type: 'host:hello', code, hostToken });
    const lobby = await host.next(phase('lobby'));
    expect(lobby.snapshot.totalQuestions).toBe(3);
  });

  it('no header gives the demo room', async () => {
    const res = await post();
    expect(res.status).toBe(201);
    const { code, hostToken } = await res.json();
    const host = await ws();
    host.send({ type: 'host:hello', code, hostToken });
    const lobby = await host.next(phase('lobby'));
    expect(lobby.snapshot.totalQuestions).toBe(6);
  });

  it('401 for every failure', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {}); // not-a-uuid hits the logged getQuiz catch
    const bad = [
      `Bearer ${await token({ exp: now() - 10 })}`,
      `Bearer ${await token({}, 'x'.repeat(32))}`,
      `Bearer ${await token({ sub: 'u2' })}`, // quiz owned by someone else
      `Bearer ${await token({ quizId: '00000000-0000-0000-0000-000000000000' })}`,
      `Bearer ${await token({ quizId: 'not-a-uuid' })}`,
      `Bearer ${'e30'}.${'e30'}.`, // alg none style
      'Bearer garbage',
      'Basic abc',
      'Bearer',
    ];
    for (const h of bad) {
      const res = await post(h);
      expect([h, res.status]).toEqual([h, 401]);
      expect(await res.json()).toEqual({ error: 'unauthorized' });
    }
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it('401 without roomSecret or db', async () => {
    const t = await token({});
    for (const opts of [{ db }, { roomSecret: SECRET }]) {
      const s = await startServer({ port: 0, ...opts });
      const res = await fetch(s.url + '/rooms', { method: 'POST', headers: { Authorization: `Bearer ${t}` } });
      expect(res.status).toBe(401);
      await s.close();
    }
  });

  it('CORS preflight allows Authorization', async () => {
    const res = await fetch(server.url + '/rooms', {
      method: 'OPTIONS',
      headers: { Origin: 'http://localhost:3000', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' },
    });
    expect(res.headers.get('access-control-allow-headers')?.toLowerCase()).toContain('authorization');
  });

  it('a finished token-created game is saved for the host', async () => {
    const { code, hostToken } = await (await post(`Bearer ${await token({})}`)).json();
    const host = await ws();
    host.send({ type: 'host:hello', code, hostToken });
    await host.next(phase('lobby'));
    const p = await ws();
    p.send({ type: 'player:join', code, nickname: 'ann' });
    await p.next((m) => m.type === 'joined');
    host.send({ type: 'host:start' });
    const q = await p.next(phase('question'));
    p.send({ type: 'player:answer', questionIndex: q.snapshot.questionIndex, answer: { kind: 'choice', index: 0 } });
    await host.next(phase('reveal')); // only player answered: question ends early
    host.send({ type: 'host:end' }); // ends early after 1 question
    await host.next(phase('podium'));
    await expect.poll(async () => (await db.select().from(games)).map((g) => g.hostId)).toEqual(['u1']);
  });
});
