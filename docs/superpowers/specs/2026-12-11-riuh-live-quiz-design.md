# Riuh: live multiplayer quiz — design

Date: 2026-12-11
Status: draft, awaiting approval

## Intent

A portfolio project for a frontend developer who wants to prove they can build the backend too. The audience is recruiters and engineering interviewers. The demo moment: during an interview, the interviewer scans a QR code on their phone, joins a live game, and plays against the host.

What makes it special compared with existing live-quiz apps:

1. **AI writes the quiz.** The host types a topic or pastes a URL, and a full quiz is ready to review in seconds.
2. **Unusual question types.** Beyond multiple choice: guess a number, pin a location on a map, put items in order. Scores reward being *close*, not just right, and the reveal animates everyone's answers at once.

The backend is the point, not a side detail: a server that owns the clock and the score, survives reconnects, and stores results.

"Riuh" (Indonesian: lively, noisy) is a working name; the builder may keep it.

## Goals

- Host signs in, creates a quiz (by hand or with AI), edits it, and starts a game.
- Players join from a phone with a 6-character code or a QR code, using only a nickname (no account).
- Server-authoritative game loop: the server starts and ends each question, timestamps answers on arrival, and computes scores. Clients only display.
- A player who drops (phone locks, network blips) rejoins into the same seat with their score intact.
- Four question types: multiple choice, guess the number, pin on a map, order the items.
- Animated reveal after each question showing the distribution of all answers, then a live leaderboard; a podium at the end.
- Finished games are saved; the host can open a results page afterwards (per-question answer distribution, final ranking).
- Smooth with up to 50 players in a room.
- Deployed and publicly reachable, with a README that explains the architecture and the hard parts (what broke, how it was fixed).

## Non-goals

- Horizontal scaling across several server instances (single Node process; README explains how Redis pub/sub would scale it).
- Teams, chat, sound, native apps, payments.
- A public library or marketplace of quizzes.
- PDF upload for AI generation (topic text and URL only in v1).
- Moderation tooling.

## Anti-goals (would be a failure even if it works)

- Looks like a copy of an existing quiz product (its colours, shapes, layout, or name). The visual identity must be original.
- The timer or score is decided in the browser, so a player can cheat by editing client code.
- AI-generated questions go live without the host seeing and being able to edit them.
- A reconnect loses a player's score or puts them in as a new player.
- Fetching a host-supplied URL lets someone reach internal network addresses (SSRF).

## Constraints

- Builder is a frontend developer learning backend: prefer plain, widely known tools over clever ones; every backend concept should be explainable in the README.
- TypeScript everywhere.
- Free or near-free hosting tiers.
- AI calls go through the Vercel AI Gateway with the AI SDK (consistent with the author's other projects).

## Approaches considered

1. **Next.js web app + separate Node game server + Postgres (chosen).** One long-running Node process holds every room in memory, which is the simplest model for a server-owned clock and score. The author writes the backend themselves: state machine, WebSocket protocol, database. Two deploy targets (web on Vercel, server on Fly.io or Railway). Picked because it teaches the most transferable backend skills and is the stack recruiters recognise.
2. **Cloudflare Durable Objects (PartyServer).** One object per room gives isolated state close to players; the most elegant fit. Rejected: platform-specific concept, harder to debug for a first backend, less transferable.
3. **Everything on Vercel: WebSockets in Functions + Redis.** One deploy, but a room is not guaranteed to stay on one instance, so room state must live in Redis with pub/sub from day one. Rejected: distributed-state concepts are too much for a first backend project.

Also rejected: managed realtime services (Supabase Realtime, Liveblocks). They leave the game logic thin on the server, which works against the reason for the project.

## Decided

### Architecture

Monorepo (npm workspaces or pnpm, builder's call):

- `apps/web` — Next.js (App Router). Host pages (sign in, quiz editor, AI generator, host game screen, results) and player pages (join, play). Talks to the game server over WebSocket and to its own route handlers / server actions for quiz CRUD and AI generation.
- `apps/server` — Node + Hono (HTTP: health, room creation) + `ws` (game traffic). Holds live rooms in memory. Writes finished-game data to Postgres.
- `packages/shared` — message types and zod schemas for every WebSocket message, question types, scoring functions (so the web app can show "how scoring works" with the same code, but only the server's result counts).
- Postgres with Drizzle ORM (hosted on Neon or Supabase Postgres, builder's call). Both apps use the same schema package.

### Identity

- Hosts sign in with GitHub (Better Auth; Auth.js is now maintained by the Better Auth team, which recommends Better Auth for new projects). Recruiters have GitHub accounts, so they can host too.
- Players have no account: nickname only. On join the server issues a random player token; the client keeps it in `localStorage` keyed by room code and sends it on reconnect.
- Creating a room requires a host session; the web app asks the server to create the room with a short-lived signed token proving the host's identity (shared secret between web and server).

### Try-it-alone demo

Anyone visiting must be able to try it without the author present, often alone on a laptop.

- "Try a demo" button: no login, starts a room with a built-in sample quiz covering all four question types. Guests cannot use AI generation or save quizzes.
- The guest can add 3–8 bot players. Bots are server-side fake players that answer after random delays with plausible accuracy, so the reveal and leaderboard look alive. They are excluded from saved results.
- The guest can also join as a real player by scanning the QR with their phone, or by opening the player link in a second tab.

### Game loop (server state machine per room)

`lobby → question → reveal → leaderboard → (next question | podium) → ended`

- The host only runs the game from a big screen and never answers (decided by the author). In a demo, the author joins from a phone as an ordinary player. A connection is either host or player, never both.
- Host controls: start game, next, skip, end. Only the host connection may send these.
- `question`: server sends the question (without the answer) plus `endsAt` (server timestamp); clients sync their clock offset on connect and show a countdown. Answers arriving after `endsAt` (plus a small grace for latency, builder's call) are rejected. The question ends early once every connected player has answered.
- `reveal`: server sends the correct answer, the full answer distribution, and each player's points.
- One answer per player per question; later submissions are ignored.
- If the host disconnects, the current question still ends on its own clock (`endsAt` never moves); the game then waits at reveal/leaderboard until the host reconnects. The room is discarded after 10 minutes with no host.
- Late joins are allowed: a player joining mid-game starts at 0 points and may answer the current question if time remains.
- Score ties share a rank; ties at the podium are broken by total answer time (lower wins).
- Disconnected players keep their seat; a reconnect within the game restores nickname, score and whether they already answered the current question.

### Question types and scoring

All types give 0–1000 points per question.

- **Multiple choice** (2–4 options, one correct): correct answers score 500–1000 depending on speed (linear from 1000 at 0 s to 500 at the time limit); wrong scores 0.
- **Guess the number** (answer is a number, with a sensible range given to players): points by relative error, e.g. full points within 1 %, falling to 0 at 50 % error (exact curve is the builder's call, but it must be in `packages/shared` and unit tested).
- **Pin on a map** (answer is a lat/lng): distance by haversine; full points within a radius set per question, falling to 0 at a max distance set per question.
- **Order the items** (3–6 items): points proportional to how many items are in the correct position (or a rank-correlation measure; builder's call).

Speed bonus applies only to multiple choice.

### Reveal

- Multiple choice: bars per option filling in.
- Number: a number line with every guess as a dot and the true answer marked.
- Map: every pin dropped on the map, the true location, and distance rings.
- Order: the correct order with how many players placed each item correctly.

### AI quiz generation

- Input: a topic (free text) or a URL, plus number of questions (5–15) and which question types to include.
- URL fetch happens server-side with SSRF protection: http/https only, ports 80/443, resolve DNS and refuse private, loopback, link-local and cloud-metadata addresses, follow at most 3 redirects re-checking each hop, size and time limits. Extract readable text before sending to the model.
- The model returns structured output validated with zod (`generateObject` / AI SDK structured output). Invalid items are dropped or retried once; the host is told how many were dropped.
- Generated quizzes open in the editor as a draft; nothing is playable until the host saves it.
- Questions are written in the language of the input.
- Map questions must include coordinates; the editor shows the pin so the host can correct it.
- Rate limit AI generation per host (10 per day) and globally (100 per day across all hosts), plus an env-var kill switch that disables generation entirely.

### Data (Postgres)

Roughly: `users`, `quizzes` (owner, title, draft flag), `questions` (quiz, position, type, prompt, payload JSON per type, time limit), `games` (quiz snapshot, host, started/ended at), `game_players` (nickname, final score, rank), `answers` (game, question index, player, value JSON, received-at, points). Live state stays in memory; the game and its answers are written when the game ends (and optionally per question, builder's call). The quiz is snapshotted into the game so later edits do not change past results.

### Quality

- Unit tests for every scoring function and for the room state machine (driven by a fake clock).
- One end-to-end test with Playwright: a host and several player browser contexts play a full game, including one player reconnecting mid-question.
- Messages from clients are validated with zod at the server boundary; unknown or malformed messages are dropped.
- Basic per-connection rate limiting on the WebSocket.

### Deploy

- Web on Vercel (free), database on a hosted Postgres free tier.
- **Hard constraint: $0 running cost** (decided by the author: the goal is to show off and let anyone try it, not to pay for uncertain use).
- Game server on Render's free web service. It sleeps after ~15 minutes without traffic and takes ~1 minute to wake. The web app therefore shows a "waking the server…" screen that polls `/health` before any host or join action, and the README explains why. Moving to a paid always-on host later must need only a deploy change, no code change.
- AI generation runs on a free-tier model through the AI Gateway (as in cek-penipuan); when free credits run out, generation reports "unavailable" and the rest of the app keeps working.
- README: architecture diagram, the game-loop state machine, how cheating is prevented, how reconnect works, what would change to scale past one server.

### Build order

1. Realtime core with multiple choice only: rooms, join by code/QR, server clock, scoring, reconnect, leaderboard, podium, bot players. Hard-coded quiz (this becomes the guest demo).
2. Persistence and host auth: quiz CRUD, editor, saved games, results page.
3. The three other question types with their reveals.
4. AI generation (topic, then URL).
5. Deploy, README, demo video/GIF.

Each step is demoable on its own.

## Left to the builder

- Visual design and branding (original; see anti-goals). The author is a frontend developer and will likely want to own this.
- Package manager, exact libraries for map rendering (e.g. MapLibre with free tiles) and animation.
- Exact scoring curves for number/order, grace window for late answers, clock-sync method.
- Whether answers are written to the DB per question or at game end.
- Postgres provider (Neon vs Supabase Postgres).

## Calls made by Claude (not explicitly confirmed by the author)

- Working name "Riuh".
- Host login with GitHub via Better Auth; players without accounts.
- UI language: English (recruiter audience); AI questions follow the input's language.
- 50 players per room as the target.
- Hono + `ws` for the server, Drizzle for the database.
- PDF upload left out of v1.
- Host disconnect: question ends on its own clock, game waits after it (no clock freezing).
- Late joins allowed, starting at 0 points.
- AI cost guard: 10/day per host, 100/day global, env kill switch.
- Render free tier for the game server, with a warm-up screen.
- Guest demo mode without login, with server-side bot players.
