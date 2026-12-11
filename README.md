# Riuh

A live multiplayer quiz, built as a portfolio project. A host opens a room on a big screen, players join from their phones with a code or QR, and everyone answers against the clock.

Step 1 is the realtime core: rooms, a server-owned game clock, scoring, bots, reconnect, and a demo quiz of 6 multiple-choice questions. Step 2 adds Postgres, sign-in, a quiz editor, hosting saved quizzes and results pages (see [Step 2](#step-2-accounts-saved-quizzes-results)). The guest demo still needs no login and writes nothing to the database.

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

Checks (`npm run e2e` starts its own servers on :3000 and :8787, so stop any running ones first, and uses a separate `riuh_e2e` database that it creates and wipes; it needs local Postgres running):

```bash
npm test        # Vitest, per workspace
npm run e2e     # Playwright: guest demo and a saved-quiz game in real browsers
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

## Step 2: accounts, saved quizzes, results

Hosts sign in (GitHub), build quizzes in an editor, host them, and see results afterwards. Players never have accounts.

### Local setup

```bash
brew install postgresql@17 && brew services start postgresql@17
/opt/homebrew/opt/postgresql@17/bin/createdb riuh   # or add that bin dir to PATH first
cp .env.example .env                                # then set ROOM_SECRET and BETTER_AUTH_SECRET (left empty on purpose)
openssl rand -hex 32                                # run twice: ROOM_SECRET, BETTER_AUTH_SECRET
npm run db:migrate
```

`.env` at the repo root is the single env file (git-ignored); `.env.example` lists every variable. Then start both apps as above and open http://localhost:3000/signin.

Sign-in options:

- **GitHub**: create an OAuth App at github.com/settings/developers with callback URL `http://localhost:3000/api/auth/callback/github`, and put its id and secret in `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`.
- **Dev sign-in**: set `AUTH_DEV_LOGIN=1` for an email and password form that creates the account on first use. Local development only: the auth module refuses to start with it on Vercel production.

### Room-token handshake

The game server holds all game state but has no accounts. The web app proves who is hosting with a short-lived signed token.

```
 Host browser          Web (Next.js)              Game server
      | click "Host"        |                          |
      |-- server action --->|                          |
      |                     | check session, quiz owner|
      |<-- JWT (HS256, 60 s)|  claims: sub, quizId, exp|
      |-- POST /rooms, Authorization: Bearer <JWT> ---->|
      |                     |      verify signature + exp (ROOM_SECRET),
      |                     |      check quiz belongs to sub (DB), load quiz
      |<-- { code } -----------------------------------|
      |-- WebSocket, host joins the room by code ---->|
```

`ROOM_SECRET` is shared by web and server. A missing, forged or expired token, or a quiz the user does not own, gets HTTP 401 with no detail. `POST /rooms` without the header still creates the guest demo room.

### Data model

| Table | Purpose |
| --- | --- |
| `user`, `session`, `account`, `verification` | Better Auth's tables (hosts only). |
| `quizzes` | A host's quiz: owner, title, timestamps. |
| `questions` | Questions of a quiz in order: prompt, options and correct index (JSON), time limit. |
| `games` | One finished game: host, quiz snapshot (JSON), questions played, start and end time. `quiz_id` is nulled if the quiz is deleted. |
| `game_players` | Real players of a game: nickname, final score, rank, total answer time. |
| `answers` | Each answer: game, question index, player, value, receive time, points. |

Every quiz and game read or write is filtered by the signed-in user's id; someone else's id in a URL returns 404.

### What is saved, and when

- A game is written once, when the room first enters `podium`, and only for rooms created with a room token. Guest demo rooms are never saved.
- Only questions that actually started count. If the host ends early, the game holds just those; a game where no question started saves nothing.
- The quiz is stored as a JSON snapshot of what was played, so editing or deleting the quiz later does not change past results.
- Answers are written at game end, not per question.
- Players who never answered appear with 0 points. A player who left mid-game keeps their nickname and score.
- A database failure is logged and never affects the live room.

### Why bots are excluded

Bots exist to make a lobby feel full when testing alone. They are not people: saving them would put fake names in rankings and inflate answer counts. Saved ranks are recomputed among real players only, so the results show what the humans in the room did.

## Scaling past one server

Rooms live in the memory of one process, so today there is exactly one server. To go beyond that: route each room to one node (sticky rooms by code), and fan out room events between nodes with Redis pub/sub, keeping room state in Redis or rebuilding it from persisted data.

## Roadmap

- ~~Persistence (Postgres) and GitHub auth, results pages~~ (step 2, done)
- More question types
- AI quiz generation
- Deploy: server on Render free tier, web on Vercel
