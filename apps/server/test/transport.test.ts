import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WebSocket from 'ws';
import { startServer } from '../src/transport';

type Msg = Record<string, any>;
type Client = { ws: WebSocket; inbox: Msg[]; closed: Promise<number>; next(pred: (m: Msg) => boolean): Promise<Msg> };

let server: Awaited<ReturnType<typeof startServer>>;
let clients: WebSocket[] = [];

beforeEach(async () => {
  vi.spyOn(console, 'debug').mockImplementation(() => {}); // malformed-message / ws error logs
  server = await startServer({ port: 0 });
});
afterEach(async () => {
  vi.restoreAllMocks();
  clients.forEach((c) => c.terminate());
  clients = [];
  await server.close();
});

const connect = async (): Promise<Client> => {
  const ws = new WebSocket(server.url.replace('http', 'ws') + '/ws');
  clients.push(ws);
  ws.on('error', () => {});
  const inbox: Msg[] = [];
  const waiters: Array<{ pred: (m: Msg) => boolean; resolve: (m: Msg) => void }> = [];
  ws.on('message', (d) => {
    const m = JSON.parse(String(d));
    inbox.push(m);
    const i = waiters.findIndex((w) => w.pred(m));
    if (i >= 0) waiters.splice(i, 1)[0].resolve(m);
  });
  const closed = new Promise<number>((r) => ws.on('close', (code) => r(code)));
  await new Promise((r) => ws.on('open', r));
  return {
    ws,
    inbox,
    closed,
    next: (pred) => {
      const hit = inbox.find(pred);
      return hit ? Promise.resolve(hit) : new Promise((resolve) => waiters.push({ pred, resolve }));
    },
  };
};
const send = (c: Client, m: object) => c.ws.send(JSON.stringify(m));
const isPhase = (p: string) => (m: Msg) => m.type === 'state' && m.snapshot.phase === p;

const makeRoom = async () => {
  const res = await fetch(server.url + '/rooms', { method: 'POST' });
  expect(res.status).toBe(201);
  return (await res.json()) as { code: string; hostToken: string };
};
const join = async (code: string, nickname: string) => {
  const c = await connect();
  send(c, { type: 'player:join', code, nickname });
  const joined = await c.next((m) => m.type === 'joined');
  return { c, joined };
};

describe('transport', () => {
  it('GET /health', async () => {
    const res = await fetch(server.url + '/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('runs a game start: players receive question state', async () => {
    const { code, hostToken } = await makeRoom();
    const host = await connect();
    send(host, { type: 'host:hello', code, hostToken });
    await host.next(isPhase('lobby'));
    const a = await join(code.toLowerCase(), 'ann');
    const b = await join(code, 'bob');
    send(host, { type: 'host:start' });
    await a.c.next(isPhase('question'));
    await b.c.next(isPhase('question'));
  });

  it('garbage does not close the socket; next valid message works', async () => {
    const c = await connect();
    c.ws.send('garbage');
    send(c, { type: 'hack' });
    send(c, { type: 'ping', clientTime: 5 });
    const pong = await c.next((m) => m.type === 'pong');
    expect(pong.clientTime).toBe(5);
    expect(typeof pong.serverTime).toBe('number');
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
  });

  it('burst of 500 messages closes with 1008; others unaffected', async () => {
    const other = await connect();
    const spammer = await connect();
    for (let i = 0; i < 500; i++) send(spammer, { type: 'ping', clientTime: i });
    expect(await spammer.closed).toBe(1008);
    send(other, { type: 'ping', clientTime: 1 });
    await other.next((m) => m.type === 'pong');
  });

  it('oversize frame closes with 1009; others unaffected', async () => {
    const other = await connect();
    const big = await connect();
    big.ws.send('x'.repeat(20 * 1024));
    expect(await big.closed).toBe(1009);
    send(other, { type: 'ping', clientTime: 1 });
    await other.next((m) => m.type === 'pong');
  });

  it('player resume with token yields same playerId', async () => {
    const { code } = await makeRoom();
    const { c, joined } = await join(code, 'ann');
    c.ws.close();
    await c.closed;
    const c2 = await connect();
    send(c2, { type: 'player:resume', code, playerToken: joined.playerToken });
    const again = await c2.next((m) => m.type === 'joined');
    expect(again.playerId).toBe(joined.playerId);
    expect(again.playerToken).toBe(joined.playerToken);
  });

  it('resume replaces the old socket', async () => {
    const { code } = await makeRoom();
    const { c, joined } = await join(code, 'ann');
    const c2 = await connect();
    send(c2, { type: 'player:resume', code, playerToken: joined.playerToken });
    await c2.next((m) => m.type === 'joined');
    await c.closed;
  });

  it('unknown code => room_not_found', async () => {
    const c = await connect();
    send(c, { type: 'player:join', code: 'ZZZZZZ', nickname: 'x' });
    expect((await c.next((m) => m.type === 'error')).code).toBe('room_not_found');
  });

  it('host:hello with wrong token => bad_token', async () => {
    const { code } = await makeRoom();
    const c = await connect();
    send(c, { type: 'host:hello', code, hostToken: 'nope' });
    expect((await c.next((m) => m.type === 'error')).code).toBe('bad_token');
  });

  it('second host socket replaces the first', async () => {
    const { code, hostToken } = await makeRoom();
    const h1 = await connect();
    send(h1, { type: 'host:hello', code, hostToken });
    await h1.next(isPhase('lobby'));
    const h2 = await connect();
    send(h2, { type: 'host:hello', code, hostToken });
    await h2.next(isPhase('lobby'));
    await h1.closed;
  });

  it('player socket sending host commands gets not_host; room unchanged', async () => {
    const { code, hostToken } = await makeRoom();
    const host = await connect();
    send(host, { type: 'host:hello', code, hostToken });
    const { c } = await join(code, 'ann');
    for (const m of [{ type: 'host:start' }, { type: 'host:next' }, { type: 'host:end' }, { type: 'host:addBots', count: 3 }]) send(c, m);
    await vi_wait(() => c.inbox.filter((m) => m.type === 'error' && m.code === 'not_host').length === 4);
    send(c, { type: 'ping', clientTime: 1 });
    await c.next((m) => m.type === 'pong');
    expect(c.inbox.some(isPhase('question'))).toBe(false);
    expect(c.inbox.filter((m) => m.type === 'state').at(-1)!.snapshot.players).toHaveLength(1);
  });

  it('unbound socket sending host command or answer gets not_host', async () => {
    const c = await connect();
    send(c, { type: 'host:start' });
    expect((await c.next((m) => m.type === 'error')).code).toBe('not_host');
    send(c, { type: 'player:answer', questionIndex: 0, answer: { kind: 'choice', index: 0 } });
    await vi_wait(() => c.inbox.filter((m) => m.type === 'error').length === 2);
  });
});

const vi_wait = async (cond: () => boolean) => {
  for (let i = 0; i < 100 && !cond(); i++) await new Promise((r) => setTimeout(r, 10));
  expect(cond()).toBe(true);
};

describe('replacement', () => {
  it('a second resume closes the first socket with 4001', async () => {
    const { code } = await makeRoom();
    const { c, joined } = await join(code, 'ann');
    const c2 = await connect();
    send(c2, { type: 'player:resume', code, playerToken: joined.playerToken });
    await c2.next((m) => m.type === 'joined');
    expect(await c.closed).toBe(4001);
  });

  it('a second host:hello closes the first host socket with 4001', async () => {
    const { code, hostToken } = await makeRoom();
    const h1 = await connect();
    send(h1, { type: 'host:hello', code, hostToken });
    await h1.next(isPhase('lobby'));
    const h2 = await connect();
    send(h2, { type: 'host:hello', code, hostToken });
    await h2.next(isPhase('lobby'));
    expect(await h1.closed).toBe(4001);
  });
});
