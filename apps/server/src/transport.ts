import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { demoQuiz, parseClientMessage } from '@riuh/shared';
import { WebSocketServer, WebSocket } from 'ws';
import { getQuiz, saveFinishedGame, type Db } from '@riuh/db';
import { createRegistry } from './registry';
import { verifyRoomToken } from './room-token';
import type { Conn } from './registry';
import type { Room } from './room';
import type { ClientMessage, ServerMessage } from '@riuh/shared';

const WINDOW_MS = 1000;
const MAX_PER_WINDOW = 20;
const MAX_DROPPED = 200;

type Binding = { room: Room; code: string; recipient: string; conn: Conn };

export const startServer = async (opts: { port: number; db?: Db; roomSecret?: string }) => {
  const { db, roomSecret } = opts;
  const registry = createRegistry({
    clock: { now: Date.now, setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout) },
    random: Math.random, // bots and order shuffle
    saveGame: db
      ? (owner, quiz, result) => saveFinishedGame(db, { hostId: owner.userId, quizId: owner.quizId, quiz, result }).then(() => {})
      : undefined,
  });

  const app = new Hono();
  app.use('*', cors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000', allowHeaders: ['Authorization', 'Content-Type'] }));
  app.get('/health', (c) => c.json({ ok: true }));
  app.post('/rooms', async (c) => {
    const header = c.req.header('Authorization');
    if (header === undefined) return c.json(registry.create(demoQuiz), 201);
    const unauthorized = () => c.json({ error: 'unauthorized' }, 401);
    const m = /^bearer (\S+)$/i.exec(header);
    if (!m || !db || !roomSecret) return unauthorized();
    const claims = await verifyRoomToken(m[1], roomSecret);
    if (!claims) return unauthorized();
    const quiz = await getQuiz(db, claims.userId, claims.quizId).catch((e) => {
      console.error('getQuiz failed:', e instanceof Error ? e.message : 'unknown error'); // bad uuid, DB down => 401
      return null;
    });
    if (!quiz) return unauthorized();
    return c.json(registry.create(quiz, claims), 201);
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
  wss.on('connection', (ws) => {
    let binding: Binding | null = null;
    let windowStart = 0;
    let inWindow = 0;
    let dropped = 0;
    let loggedMalformed = false;

    const sendTo = (msg: ServerMessage) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    };
    const fail = (code: 'room_not_found' | 'bad_token' | 'not_host', message: string) =>
      sendTo({ type: 'error', code, message });

    const bind = (code: string, recipient: string, room: Room) => {
      const conns = registry.connections(code)!;
      const conn: Conn = { send: sendTo, close: (code, reason) => ws.close(code, reason) };
      conns.get(recipient)?.close(4001, 'replaced'); // refreshed page replaces the old socket
      conns.set(recipient, conn);
      binding = { room, code, recipient, conn };
    };

    const handle = (msg: ClientMessage) => {
      if (msg.type === 'ping') return sendTo({ type: 'pong', clientTime: msg.clientTime, serverTime: Date.now() });

      if (msg.type === 'host:hello' || msg.type === 'player:join' || msg.type === 'player:resume') {
        if (binding) return; // already bound
        const code = msg.code.toUpperCase();
        const room = registry.get(code);
        if (!room) return fail('room_not_found', 'Room not found');
        if (msg.type === 'host:hello') {
          if (!room.hostConnect(msg.hostToken)) return fail('bad_token', 'Bad host token');
          bind(code, 'host', room);
          room.hostConnect(msg.hostToken); // again, so the newly bound socket gets the state broadcast
          return;
        }
        if (msg.type === 'player:join') {
          const res = room.join(msg.nickname);
          if ('error' in res) return sendTo({ type: 'error', code: res.error, message: res.error });
          bind(code, res.playerId, room);
          sendTo({ type: 'joined', playerId: res.playerId, playerToken: res.playerToken });
          room.resume(res.playerToken); // triggers the state broadcast to the now-bound socket
          return;
        }
        const res = room.resume(msg.playerToken);
        if ('error' in res) return fail('bad_token', 'Bad player token');
        bind(code, res.playerId, room);
        sendTo({ type: 'joined', playerId: res.playerId, playerToken: msg.playerToken });
        room.resume(msg.playerToken);
        return;
      }

      if (!binding) return fail('not_host', 'Not bound to a room');
      if (msg.type === 'player:answer') {
        if (binding.recipient === 'host') return fail('not_host', 'Host cannot answer');
        return binding.room.answer(binding.recipient, msg.questionIndex, msg.answer);
      }
      if (binding.recipient !== 'host') return fail('not_host', 'Host only');
      if (msg.type === 'host:start') binding.room.start();
      else if (msg.type === 'host:next') binding.room.next();
      else if (msg.type === 'host:end') binding.room.end();
      else if (msg.type === 'host:addBots') binding.room.addBots(msg.count);
    };

    ws.on('message', (data) => {
      const now = Date.now();
      if (now - windowStart >= WINDOW_MS) {
        windowStart = now;
        inWindow = 0;
      }
      if (++inWindow > MAX_PER_WINDOW) {
        if (++dropped > MAX_DROPPED) ws.close(1008, 'rate limit');
        return;
      }
      const msg = parseClientMessage(String(data));
      if (!msg) {
        if (!loggedMalformed) console.debug('dropped malformed message'); // once per connection, no flood
        loggedMalformed = true;
        return;
      }
      handle(msg);
    });

    let loggedError = false;
    ws.on('error', (err) => {
      if (!loggedError) console.debug('ws error', err.message);
      loggedError = true;
    }); // e.g. oversize frame: ws closes the socket itself; unhandled 'error' would crash the process

    ws.on('close', () => {
      if (!binding) return;
      const { room, code, recipient, conn } = binding;
      const conns = registry.connections(code);
      if (conns?.get(recipient) !== conn) return; // already replaced by a newer socket
      conns.delete(recipient);
      if (recipient === 'host') room.hostDisconnect();
      else room.playerDisconnect(recipient);
    });
  });

  const server = serve({ fetch: app.fetch, port: opts.port });
  server.on('upgrade', (req, socket, head) => {
    if (new URL(req.url ?? '/', 'http://x').pathname !== '/ws') return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;

  return {
    url: `http://localhost:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        wss.clients.forEach((c) => c.terminate());
        wss.close();
        server.close(() => resolve());
        (server as { closeAllConnections?: () => void }).closeAllConnections?.();
      }),
  };
};
