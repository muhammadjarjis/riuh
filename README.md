# Riuh

A live multiplayer quiz, built as a portfolio project. A host opens a room on a big screen, players join from their phones with a code or QR, and everyone answers against the clock.

Step 1 (this repo today) is the realtime core: rooms, a server-owned game clock, scoring, bots, reconnect, and a demo quiz of 6 multiple-choice questions. There is no database or login yet.

## Run locally

```bash
npm install
npm run dev -w @riuh/server   # game server on :8787
npm run dev -w web            # Next.js app on :3000
```

Open http://localhost:3000 and press **Try a demo**. The host screen shows a room code and a QR. To join from a phone on the same Wi-Fi, run both apps against your LAN address (e.g. `192.168.1.20`). `WEB_ORIGIN` is the server's CORS origin (default `http://localhost:3000`); `NEXT_PUBLIC_SERVER_URL` tells the web app where the server is:

```bash
WEB_ORIGIN=http://192.168.1.20:3000 npm run dev -w @riuh/server
NEXT_PUBLIC_SERVER_URL=http://192.168.1.20:8787 npm run dev -w web
```

Next.js dev blocks requests from other hostnames, so add the LAN IP to `allowedDevOrigins` in `apps/web/next.config.ts` (`allowedDevOrigins: ['192.168.1.20']`, hostname only, no port). Then open the host screen at `http://192.168.1.20:3000` and scan the QR (it encodes the page origin). Add bots from the lobby if you are testing alone.

Checks:

```bash
npm test        # Vitest, per workspace
npm run e2e     # Playwright: full game in real browsers (starts both servers if not running)
```

## Architecture

```
 host browser ──┐                       ┌───────────────────────┐
 player phones ─┼── HTTP (POST /rooms) ─▶  apps/server          │
                └── WebSocket ─────────▶  Hono + ws             │
      apps/web (Next.js)               │  rooms in memory,     │
                                       │  one state machine    │
   packages/shared ◀── types + zod ────▶  per room              │
   (protocol, schemas)                 └───────────────────────┘
```

- `packages/shared`: message types and zod schemas used by both sides.
- `apps/server`: owns all game state. Clients only send intents and render snapshots.
- `apps/web`: host screen (big display) and player screen (phone).

## Game state machine

```
lobby ─▶ question ─▶ reveal ─▶ leaderboard ─▶ question ─▶ … ─▶ podium ─▶ ended
```

A question ends when its timer runs out or every connected player (bots included) has answered. The host advances reveal, leaderboard and podium with its buttons.

## How cheating is prevented

- The server owns the clock. Each question has an `endsAt`; answers arriving after `endsAt` + 500 ms grace are dropped. Clients only use a synced offset to draw the countdown.
- One answer per player per question; later ones are ignored.
- Scoring happens only on the server. The correct answer is not sent to clients until the reveal.
- Every incoming message is validated with zod.
- Rate limit of 20 messages/s per connection (persistent offenders are disconnected) and a 16 KiB frame cap.

## Reconnect

On join the server issues a player token, stored in `localStorage` (`riuh:player:<code>`). If the socket drops or the page reloads, the client reconnects with the token and gets the same seat, score and current phase back. The seat is kept while the game runs. The host token lives in `sessionStorage`.

## Scaling past one server

Rooms live in the memory of one process, so today there is exactly one server. To go beyond that: route each room to one node (sticky rooms by code), and fan out room events between nodes with Redis pub/sub, keeping room state in Redis or rebuilding it from persisted data.

## Roadmap

- Persistence (Postgres) and GitHub auth, results pages
- More question types
- AI quiz generation
- Deploy: server on Render free tier, web on Vercel
