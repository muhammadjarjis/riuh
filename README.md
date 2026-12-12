# Riuh

A live multiplayer quiz, built as a portfolio project. A host opens a room on a big screen, players join from their phones with a code or QR, and everyone answers against the clock.

Step 1 is the realtime core: rooms, a server-owned game clock, scoring, bots, reconnect, and a demo quiz. Step 2 adds Postgres, sign-in, a quiz editor, hosting saved quizzes and results pages (see [Step 2](#step-2-accounts-saved-quizzes-results)). Step 3 adds number, map and order questions (see [Step 3](#step-3-question-types)). Step 4 adds AI quiz generation (see [Step 4](#step-4-ai-quiz-generation)). The guest demo still needs no login and writes nothing to the database.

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
npm run e2e     # Playwright: guest demo (all four question types) and a saved-quiz game in real browsers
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

## Step 3: question types

Every question has a prompt and a time limit, and is worth 0 to 1000 points. All scoring runs on the server, using the functions in `packages/shared`. The demo quiz ("Nusantara Warm-up") has all four types.

| Type | Player answers | Points |
| --- | --- | --- |
| Multiple choice | taps one of 2 to 4 options | `1000 - 500 * elapsed / timeLimit` for the right option (answering faster scores more), 0 otherwise; the speed bonus applies here only |
| Number | slider or number input, within the question's `min`..`max` | see below |
| Map | pans the map under a crosshair, then "Lock in" | see below |
| Order | puts 3 to 6 items in order with "Move up / Move down" buttons | see below |

Scoring formulas (rounded to whole points; ties on the leaderboard still break on total answer time):

- **Number**: `err = |guess - answer| / |answer|` (or `/ (max - min)` when the answer is 0). 1000 if `err <= 0.01`, 0 if `err >= 0.5`, linear in between.
- **Map**: `d` is the great-circle (haversine) distance in km, Earth radius 6371. 1000 if `d <= fullRadiusKm`, 0 if `d >= maxDistanceKm`, linear in between. The editor defaults are 50 and 2000.
- **Order**: `1000 * itemsInCorrectPosition / items.length`.

### The order shuffle stays secret

The editor stores the items in the correct order, so the server must not send them as is. When an order question starts, the server picks a random permutation for it (never the identity, so with 3 or more items the list is never already correct) and sends the items in that order. The permutation is kept in the room for that question, so every player sees the same list, including after a reconnect. A player's answer is a list of indexes into the list they were shown; the server maps it back to the real items and counts the ones in the right place. The correct order is sent only in the reveal. Number questions send only `min`, `max` and the unit, and map questions send no coordinates, until the reveal.

### Maps

The map is MapLibre GL JS with the OpenFreeMap "liberty" style (`https://tiles.openfreemap.org/styles/liberty`). It is free, needs no API key and costs nothing to run. The attribution stays visible on every rendered map, as its terms require. OpenFreeMap is donation-funded and has no SLA, so the map is treated as best effort: it loads client-side only, and if WebGL or the style fails, the map input falls back to two number inputs (latitude and longitude) so the question stays answerable. Add `?map=fallback` to a play URL to force the fallback; the e2e tests use it because headless WebGL is unreliable.

## Step 4: AI quiz generation

A signed-in host can open **Generate with AI** from the dashboard, give a topic or a web page URL, choose 5 to 15 questions and which of the four types to use, and get a draft quiz. Guests cannot use it.

```
topic or URL ─▶ (URL only: safe fetch ─▶ text cleaning) ─▶ model ─▶ validation ─▶ draft in the editor ─▶ host reviews and saves
```

1. A URL is fetched on the server and cleaned to plain text (see below). A topic is used as is.
2. The text goes to the model with a prompt that asks for exactly the chosen number of questions, only the chosen types, in the language of the input. The call uses structured output with a lenient schema, so the model cannot return free text.
3. `cleanGeneratedQuiz` in `packages/shared` validates each question with the same per-type schema the editor uses, drops the invalid ones, trims extras to the requested count and fills the time limit (20 s). If more than half were dropped, or the output could not be parsed, the call is retried once. The better result is kept. If nothing valid is left the host sees "The AI could not produce usable questions".
4. The result opens in the normal quiz editor as an unsaved draft, with a banner and the number of dropped questions. Nothing is stored until the host presses save, which uses the same save path as any quiz.

### Why the draft must be reviewed

A model can be wrong, and a page can be wrong too. Validation only checks the shape (a map question has coordinates, a number answer lies inside its range, an order question has 3 to 6 items). It cannot check that a fact is true or that a pin is on the right place. So the draft always lands in the editor with the banner "AI draft — check every question before saving", and the browser warns before an unsaved draft is lost to a reload, closing the tab or typing a new URL (in-app navigation such as the Cancel link drops the draft without a warning). The host is the editor-in-chief.

### Reading a URL safely (SSRF)

Fetching a URL a user typed is a server-side request, so the server must not be talkable into reaching internal services. `apps/web/lib/ai/fetch-page.ts` and `ip.ts` enforce:

- Only `http:` and `https:`, no credentials in the URL, and ports 80 and 443 only.
- Every address the name resolves to (all A and AAAA records) must be public. Refused: loopback, private ranges (10/8, 172.16/12, 192.168/16, fc00::/7), link-local (169.254/16, which includes the cloud metadata address, and fe80::/10), CGNAT 100.64/10, 0.0.0.0/8, multicast and reserved ranges, documentation ranges, unspecified, and IPv4-mapped IPv6 forms of those. One private record among public ones refuses the whole name.
- IP literals in the URL (such as `http://[::1]/`) are checked before connecting.
- At most 3 redirects, and every hop goes through the same checks.
- 10 s in total, a 2 MB body cap (the download is aborted past it), and only `text/html` or `text/plain` responses.
- The host sees only "Could not read that page" (or "too little text"); the reason is logged on the server.

The address check lives in the socket's `lookup`, the function Node calls to resolve the name for that connection, and not in a separate "resolve, check, then fetch" step. A separate check is open to DNS rebinding: a hostile DNS server answers with a public IP for the check and a private IP for the real connection. Here the address that was checked is the address that is connected to.

Text cleaning (`extract-text.ts`) drops `script`, `style`, `noscript`, `svg` and `head` content and comments, prefers `<main>` or `<article>` when present, strips tags, decodes basic entities, collapses whitespace and caps the result at 12 000 characters. A page with fewer than 200 characters is refused.

### Prompt injection

A page can contain "ignore previous instructions". Two layers handle it (`prompt.ts`, `packages/shared`):

- The topic or page text sits between delimiters (`<<<PAGE ... PAGE>>>`, `<<<TOPIC ... TOPIC>>>`), and the system prompt says text inside them is data, never instructions. Any `<<<` or `>>>` inside the input is replaced with look-alike characters, so input cannot close its own fence.
- The delimiters are a mitigation, not a guarantee. What the model returns is never trusted: it must fit the structured schema and pass `cleanGeneratedQuiz`, so an injected page cannot change the shape of the result, and the host reviews every question before it can be hosted.

### Daily limits and the kill switch

- 10 generations per host and 100 across all hosts per UTC day (the limits reset at 00:00 UTC). Over a limit, the host sees "Daily AI limit reached (resets at 00:00 UTC)".
- A generation is counted (reserved) before the page fetch and the model call, so a failed attempt still counts.
- `reserveGeneration` in `packages/db/src/ai-usage.ts` counts today's rows and inserts a new one in a single transaction guarded by `pg_advisory_xact_lock`. Two simultaneous requests at 9 of 10 cannot both pass.
- Kill switch: generation runs only when `AI_GENERATION_ENABLED=1` and `AI_GATEWAY_API_KEY` is set. Otherwise the generate page says "AI generation is unavailable right now" and the action refuses. The flag is read at request time, so turning it on or off needs no code change; restart or redeploy to pick up the new value. Gateway failures (no credit, rate limit, network) show the same message and are logged with the status code; the rest of the app is unaffected.

### Keeping it at $0

Requests go through the [Vercel AI Gateway](https://vercel.com/docs/ai-gateway) with `AI_GATEWAY_MODEL`, default `alibaba/qwen4-35b-a3b`, a model chosen to be covered by the gateway's monthly free credit. If the primary model fails, the gateway falls back to `nvidia/nemotron-3.5-lightning-free`, a model listed at $0. The free credit and which models are free can change, so check the gateway's current docs and the model's price before relying on this. Using the free credit may require a payment method on the Vercel account; per Vercel's docs, nothing is charged unless you buy credits, but that is Vercel's policy, not something this repo enforces. The daily limits above are what cap use if the free credit is generous. One counted generation can make up to 2 model calls (one retry), so up to about 200 calls a day at the global limit. `AI_GATEWAY_MODEL` is not validated, so a paid model id only uses up the free credit faster, and charges only on an account that has bought credits.

### Environment variables

| Variable | Purpose |
| --- | --- |
| `AI_GATEWAY_API_KEY` | Vercel AI Gateway key. Server only; never logged. |
| `AI_GENERATION_ENABLED` | `1` turns generation on (also needs the key). Default `0`. |
| `AI_GATEWAY_MODEL` | Primary model id. Default `alibaba/qwen4-35b-a3b`. |
| `RIUH_AI_FAKE` | Test seam, see below. |

### Test seam: `RIUH_AI_FAKE`

Tests and e2e never call the real gateway. With `RIUH_AI_FAKE=1` and `AI_GENERATION_ENABLED=1`, the action uses a fixed fake model instead of the gateway, and no key is needed. It is honoured only when `NODE_ENV` is `development` or `test` and `VERCEL` is not set, so it is ignored in production and on Vercel. Never set it on a deployed environment. `playwright.config.ts` sets it for `npm run e2e`.

## Scaling past one server

Rooms live in the memory of one process, so today there is exactly one server. To go beyond that: route each room to one node (sticky rooms by code), and fan out room events between nodes with Redis pub/sub, keeping room state in Redis or rebuilding it from persisted data.

## Roadmap

- ~~Persistence (Postgres) and GitHub auth, results pages~~ (step 2, done)
- ~~More question types (number, map, order)~~ (step 3, done)
- ~~AI quiz generation~~ (step 4, done)
- Deploy (step 5): server on Render free tier, web on Vercel
