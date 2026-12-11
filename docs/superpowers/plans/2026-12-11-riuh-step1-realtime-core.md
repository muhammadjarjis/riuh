# Riuh step 1: realtime core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable live quiz with multiple-choice questions: a guest starts a demo room, players join by code or QR (or bots are added), the server runs the clock and the score, players survive reconnects, and the game ends on a podium.

**Architecture:** npm-workspaces monorepo. `packages/shared` holds message schemas (zod), quiz types, scoring and ranking, and the demo quiz. `apps/server` is one Node process (Hono for HTTP, `ws` for game traffic) holding every room in memory as a state machine with an injected clock. `apps/web` is Next.js; every client renders the room snapshot the server broadcasts and never decides time or score.

**Tech Stack:** TypeScript 5, Node 22+, npm workspaces, zod, Hono + `@hono/node-server`, `ws`, Next.js (App Router) + Tailwind, `qrcode`, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-11-riuh-live-quiz-design.md` (this plan covers "Build order" step 1 plus the guest demo and bots; no DB, no auth, no AI, no other question types yet).

## Global Constraints

- TypeScript everywhere; ESM modules.
- Server-authoritative: question start, `endsAt`, answer acceptance and points are decided only in `apps/server`. Clients only display.
- All client→server messages validated with zod at the server boundary; malformed or unknown messages are dropped (logged, no crash).
- Points per question: 0–1000. Multiple choice: correct = 1000 at 0 s falling linearly to 500 at the time limit; wrong or no answer = 0.
- Late-answer grace: 500 ms after `endsAt` (builder's call, recorded here).
- One answer per player per question; later submissions ignored.
- Up to 50 players per room (bots count). Bots per room: 3–8 per add request, never above the room cap.
- Late joins allowed: start at 0 points, may answer the current question if time remains.
- Host only runs the game; a connection is host or player, never both.
- Host disconnect: the current question still ends on its own clock; the game waits after it until the host returns. Room discarded after 10 minutes with no host connection.
- Ties share a rank; on the podium ties are broken by total answer time (lower wins).
- Visual identity is original: do not copy an existing quiz product's colours, shapes, layout or name.
- Running cost $0: server must start with `PORT` from env and expose `GET /health`; web shows a warm-up screen until `/health` answers.
- UI copy in English.

## Review Focus

1. **A phone that locks mid-question and comes back after `endsAt`** — expect the player back in the same seat, same score, seeing the reveal (not a fresh join). Test in Task 4.
2. **Two people pick the same nickname (different case or trailing spaces)** — expect the second to get `nickname_taken`, not two identical names. Test in Task 3.
3. **Answer sent twice or after time is up (slow network)** — expect only the first in-time answer to count; late ones within 500 ms grace count. Test in Task 3.
4. **Client flooding messages or sending garbage JSON** — expect the server to drop them and keep serving everyone else. Test in Task 5.
5. **Client clock wrong by minutes** — expect the countdown to still match the server, because it uses the ping/pong offset. Test in Task 6.

---

## File Structure

```
package.json                     workspaces, root scripts (test, dev, e2e)
tsconfig.base.json
packages/shared/
  src/quiz.ts                    Quiz/Question types
  src/scoring.ts                 scoreMultipleChoice, rankPlayers
  src/protocol.ts                zod schemas + types for all messages and the room snapshot
  src/demo-quiz.ts               hard-coded demo quiz
  src/index.ts                   re-exports
  test/scoring.test.ts, test/protocol.test.ts
apps/server/
  src/room.ts                    Room state machine (pure: no sockets, injected clock/timers/random)
  src/bots.ts                    bot answer scheduling
  src/registry.ts                room codes, create/get/discard
  src/transport.ts               ws connection ↔ Room wiring, rate limit
  src/index.ts                   Hono app (/health, POST /rooms) + ws upgrade, listen on PORT
  test/room.test.ts, test/room-reconnect.test.ts, test/bots.test.ts, test/transport.test.ts
apps/web/
  app/page.tsx                   landing + "Try a demo"
  app/host/[code]/page.tsx       host big screen
  app/play/page.tsx              enter code
  app/play/[code]/page.tsx       player phone screen
  components/WarmUp.tsx          polls /health
  lib/useRoom.ts                 socket hook, snapshot state, clock offset
  lib/clock.ts                   computeOffset, remainingMs
  lib/clock.test.ts
e2e/full-game.spec.ts            Playwright
```

---

### Task 1: Monorepo scaffold + scoring and ranking

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `.gitignore`, `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/quiz.ts`, `packages/shared/src/scoring.ts`, `packages/shared/src/index.ts`
- Test: `packages/shared/test/scoring.test.ts`

**Interfaces:**
- Produces (`@riuh/shared`):
  - `type MultipleChoiceQuestion = { type: 'multiple_choice'; prompt: string; options: string[] /* 2–4 */; correctIndex: number; timeLimitMs: number }`
  - `type Question = MultipleChoiceQuestion` (union grows in step 3)
  - `type Quiz = { title: string; questions: Question[] }`
  - `scoreMultipleChoice(correct: boolean, elapsedMs: number, timeLimitMs: number): number`
  - `type RankInput = { id: string; score: number; totalAnswerMs: number }`
  - `rankPlayers(players: RankInput[]): Array<RankInput & { rank: number }>` — sorted by score desc, then totalAnswerMs asc; equal score ⇒ same rank (competition ranking 1,1,3).

- [ ] **Step 1:** `git init`; root `package.json` with `"private": true`, `"workspaces": ["packages/*", "apps/*"]`, scripts `test` (`npm test --workspaces --if-present`). Shared package name `@riuh/shared`, Vitest as devDependency.
- [ ] **Step 2: Write failing tests** in `scoring.test.ts`:
  - `scoreMultipleChoice(true, 0, 20000) === 1000`
  - `scoreMultipleChoice(true, 20000, 20000) === 500`
  - `scoreMultipleChoice(true, 10000, 20000) === 750`
  - `scoreMultipleChoice(true, 20400, 20000) === 500` (inside grace clamps to 500)
  - `scoreMultipleChoice(false, 1000, 20000) === 0`
  - `rankPlayers([{id:'a',score:900,totalAnswerMs:5000},{id:'b',score:900,totalAnswerMs:3000},{id:'c',score:100,totalAnswerMs:1}])` returns ids `['b','a','c']` with ranks `[1,1,3]`
- [ ] **Step 3:** Run `npm test -w @riuh/shared` → FAIL (not defined).
- [ ] **Step 4:** Implement; points rounded to integer, elapsed clamped to `[0, timeLimitMs]`.
- [ ] **Step 5:** Run → PASS. Commit `feat(shared): scoring and ranking`.

### Task 2: Protocol schemas + demo quiz

**Files:**
- Create: `packages/shared/src/protocol.ts`, `packages/shared/src/demo-quiz.ts`
- Modify: `packages/shared/src/index.ts`
- Test: `packages/shared/test/protocol.test.ts`

**Interfaces:**
- Produces:
  - `ClientMessage` (zod `discriminatedUnion('type')`) and its type:
    - `{ type: 'host:hello'; code: string; hostToken: string }`
    - `{ type: 'host:start' } | { type: 'host:next' } | { type: 'host:end' }`
    - `{ type: 'host:addBots'; count: number /* int 3–8 */ }`
    - `{ type: 'player:join'; code: string; nickname: string /* trimmed 1–20 chars */ }`
    - `{ type: 'player:resume'; code: string; playerToken: string }`
    - `{ type: 'player:answer'; questionIndex: number; choice: number }`
    - `{ type: 'ping'; clientTime: number }`
  - `parseClientMessage(raw: string): ClientMessage | null` (bad JSON or schema ⇒ `null`)
  - `type Phase = 'lobby' | 'question' | 'reveal' | 'leaderboard' | 'podium' | 'ended'`
  - `type PublicQuestion = Omit<MultipleChoiceQuestion, 'correctIndex'>`
  - `type RoomSnapshot = { code: string; phase: Phase; hostConnected: boolean; questionIndex: number; totalQuestions: number; question: PublicQuestion | null; endsAt: number | null; players: Array<{ id: string; nickname: string; score: number; connected: boolean; isBot: boolean; answered: boolean }>; reveal: { correctIndex: number; counts: number[]; points: Record<string, number> } | null; ranking: Array<{ id: string; rank: number }> ; you: { playerId: string; score: number; answeredChoice: number | null } | null }`
  - `ServerMessage`: `{ type: 'joined'; playerId: string; playerToken: string } | { type: 'state'; snapshot: RoomSnapshot } | { type: 'pong'; clientTime: number; serverTime: number } | { type: 'error'; code: 'room_not_found' | 'room_full' | 'nickname_taken' | 'bad_token' | 'not_host' | 'game_over'; message: string }`
  - `demoQuiz: Quiz` — 6 multiple-choice questions, `timeLimitMs: 20000`, original content (general knowledge with an Indonesia flavour is fine).

- [ ] **Step 1: Failing tests:** `parseClientMessage('{"type":"player:join","code":"ABC234","nickname":"  Rina "}')` returns nickname `'Rina'`; `parseClientMessage('not json') === null`; `parseClientMessage('{"type":"player:join","code":"ABC234","nickname":""}') === null`; nickname of 21 chars ⇒ `null`; `host:addBots` with `count: 9` ⇒ `null`; `{"type":"hack"}` ⇒ `null`; every `demoQuiz` question has 2–4 options and a valid `correctIndex`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. **Step 5:** Commit `feat(shared): protocol and demo quiz`.

### Task 3: Room state machine (happy path, answers, nicknames)

**Files:**
- Create: `apps/server/package.json` (`@riuh/server`, deps `@riuh/shared`, `zod`; devDeps `vitest`, `tsx`), `apps/server/tsconfig.json`, `apps/server/src/room.ts`
- Test: `apps/server/test/room.test.ts`

**Interfaces:**
- Consumes: `Quiz`, `scoreMultipleChoice`, `rankPlayers`, `RoomSnapshot`, `ServerMessage` from `@riuh/shared`.
- Produces:
  - `type Clock = { now(): number; setTimeout(fn: () => void, ms: number): unknown; clearTimeout(handle: unknown): void }`
  - `type RoomDeps = { clock: Clock; random: () => number; send: (recipient: string /* 'host' | playerId */, msg: ServerMessage) => void }`
  - `class Room { constructor(code: string, hostToken: string, quiz: Quiz, deps: RoomDeps)` with:
    - `hostConnect(token: string): boolean` / `hostDisconnect(): void`
    - `join(nickname: string): { playerId: string; playerToken: string } | { error: 'room_full' | 'nickname_taken' | 'game_over' }`
    - `resume(token: string): { playerId: string } | { error: 'bad_token' }` / `playerDisconnect(playerId: string): void`
    - `start(): void`, `next(): void`, `end(): void` (host commands)
    - `answer(playerId: string, questionIndex: number, choice: number): void`
    - `addBots(count: number): void` (implemented in Task 4)
    - `snapshotFor(recipient: string): RoomSnapshot`
    - `readonly phase: Phase`
  - After every state change the room calls `send(recipient, { type: 'state', snapshot: snapshotFor(recipient) })` for the host and every connected human player.
  - Transitions: `start` lobby→question(0). Question ends at `endsAt + 500` or as soon as every connected non-bot and bot player has answered ⇒ `reveal` (points added). `next`: reveal→leaderboard; leaderboard→question(i+1) or →podium after the last; podium→ended. `end` from any phase ⇒ podium.

- [ ] **Step 1: Failing tests** with a fake clock (`now` you advance manually, timers fired by a `tick(ms)` helper):
  - `start()` ⇒ phase `question`, snapshot `question` has no `correctIndex`, `endsAt === now + 20000`.
  - player answers correct at +5 s ⇒ after time-out phase `reveal`, `reveal.points[id] === 875`, `reveal.counts` sums to number of answers.
  - second answer from same player ignored (score unchanged, counts unchanged).
  - answer at `endsAt + 400` accepted; at `endsAt + 600` rejected.
  - all players answered at +3 s ⇒ phase `reveal` immediately (no wait).
  - `join(' rina ')` after `join('Rina')` ⇒ `{ error: 'nickname_taken' }`.
  - 51st join ⇒ `{ error: 'room_full' }`.
  - after last question `next()` twice ⇒ `podium`, `ranking` matches `rankPlayers`.
  - wrong `questionIndex` ⇒ ignored.
- [ ] **Step 2:** `npm test -w @riuh/server` → FAIL. **Step 3:** Implement `Room`. **Step 4:** → PASS. **Step 5:** Commit `feat(server): room state machine`.

### Task 4: Reconnect, late join, host absence, bots

**Files:**
- Create: `apps/server/src/bots.ts`
- Modify: `apps/server/src/room.ts`
- Test: `apps/server/test/room-reconnect.test.ts`, `apps/server/test/bots.test.ts`

**Interfaces:**
- Produces:
  - `scheduleBotAnswers(bots: Array<{ id: string }>, question: MultipleChoiceQuestion, deps: { clock: Clock; random: () => number }, answer: (botId: string, choice: number) => void): void` — each bot answers after a delay uniform in `[1000, 0.8 * timeLimitMs]`; correct with probability 0.6, otherwise a random wrong option.
  - Bot nicknames from a fixed list of original names (e.g. "Bot Kancil", "Bot Garuda"…), suffixed if repeated; `isBot: true`.
  - `Room.onEmpty: () => void` callback, fired when no host has been connected for 10 minutes (registry uses it to discard).

- [ ] **Step 1: Failing tests:**
  - player disconnects during question, question ends, player `resume(token)` ⇒ same `playerId`, same score, `you.answeredChoice` preserved, phase `reveal` in their snapshot. (Review Focus 1)
  - `resume('wrong')` ⇒ `{ error: 'bad_token' }`.
  - join during question 2 ⇒ score 0, can answer question 2 if before `endsAt`.
  - host disconnects during question ⇒ question still ends at `endsAt` (phase `reveal`); `next()` is only accepted from host so game stays at `reveal`; `hostConnected === false` in snapshots.
  - no host for 10 min ⇒ `onEmpty` called once; host reconnect within 10 min cancels it.
  - `addBots(5)` ⇒ 5 players with `isBot`; with `random` fixed to 0 all bots answer correctly at +1000 ms; `addBots` that would exceed 50 adds only up to the cap.
  - `join` when phase is `ended` ⇒ `{ error: 'game_over' }`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS. **Step 5:** Commit `feat(server): reconnect, late join, bots`.

### Task 5: Server transport (HTTP + WebSocket)

**Files:**
- Create: `apps/server/src/registry.ts`, `apps/server/src/transport.ts`, `apps/server/src/index.ts`
- Modify: `apps/server/package.json` (deps `hono`, `@hono/node-server`, `ws`; scripts `dev: tsx watch src/index.ts`, `start: tsx src/index.ts`)
- Test: `apps/server/test/transport.test.ts`

**Interfaces:**
- Produces:
  - `createRegistry(deps: { clock: Clock; random: () => number }): { create(quiz: Quiz): { code: string; hostToken: string }; get(code: string): Room | undefined }` — code: 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, unique; `hostToken`: `crypto.randomUUID()`.
  - `startServer(opts: { port: number }): Promise<{ url: string; close(): Promise<void> }>`
  - HTTP: `GET /health` ⇒ `200 {"ok":true}`; `POST /rooms` ⇒ `201 { code, hostToken }` using `demoQuiz` (step 2 adds auth and saved quizzes). CORS allows `WEB_ORIGIN` env (default `http://localhost:3000`).
  - WebSocket at `/ws`. First valid message must be `host:hello`, `player:join` or `player:resume`; that binds the socket to host or a player. `ping` ⇒ `pong` with `serverTime: Date.now()`. Socket close ⇒ `hostDisconnect`/`playerDisconnect`.
  - Rate limit: more than 20 messages in any 1 s window ⇒ excess dropped; more than 200 dropped in total ⇒ socket closed with code 1008.

- [ ] **Step 1: Failing tests** (real server on port 0, real `ws` clients):
  - `/health` 200.
  - POST `/rooms`, host hello, two players join, host start ⇒ both players receive `state` with phase `question`.
  - sending `'garbage'` and `{"type":"hack"}` does not close the socket and the next valid message still works. (Review Focus 4)
  - sending 500 messages in a burst ⇒ socket closed with 1008; other clients unaffected.
  - player socket closes, new socket `player:resume` with token ⇒ `joined` with same `playerId`.
  - `player:join` with unknown code ⇒ `error` `room_not_found`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS. **Step 5:** Commit `feat(server): http and websocket transport`.

### Task 6: Web app — warm-up, landing, host screen

**Files:**
- Create: `apps/web` via `npx create-next-app@latest apps/web --ts --tailwind --app --eslint --use-npm --no-src-dir --import-alias "@/*" --yes`, then `components/WarmUp.tsx`, `lib/clock.ts`, `lib/useRoom.ts`, `app/page.tsx`, `app/host/[code]/page.tsx`
- Test: `apps/web/lib/clock.test.ts`

**Interfaces:**
- Consumes: `RoomSnapshot`, `ServerMessage`, `ClientMessage` types from `@riuh/shared`; server URL from `NEXT_PUBLIC_SERVER_URL` (default `http://localhost:8787`).
- Produces:
  - `computeOffset(clientSend: number, serverTime: number, clientReceive: number): number` = `serverTime - (clientSend + clientReceive) / 2`
  - `remainingMs(endsAt: number, clientNow: number, offset: number): number` = `max(0, endsAt - (clientNow + offset))`
  - `useRoom(code: string, role: { kind: 'host'; hostToken: string } | { kind: 'player'; nickname?: string }): { snapshot: RoomSnapshot | null; offset: number; send(msg: ClientMessage): void; error: string | null; status: 'connecting' | 'open' | 'reconnecting' }` — sends 3 pings on open and keeps the median offset; reconnects with exponential backoff (max 5 s); player tokens stored in `localStorage` under `riuh:player:<code>` and used for `player:resume` before falling back to `player:join`.
  - `<WarmUp>{children}</WarmUp>` — polls `GET /health` every 2 s, shows "Waking the server… (free hosting sleeps when idle, about a minute)" until 200, then renders children.

- [ ] **Step 1: Failing tests** in `clock.test.ts`: `computeOffset(1000, 61000, 1200) === 59900`; `remainingMs(100000, 40000, 59900) === 100`; `remainingMs(100, 40000, 59900) === 0`. (Review Focus 5: a client clock 60 s behind still counts down correctly.)
- [ ] **Step 2:** Add Vitest to web; run → FAIL. **Step 3:** Implement clock + `useRoom` + `WarmUp`.
- [ ] **Step 4:** Landing `app/page.tsx`: inside `WarmUp`, "Try a demo" button ⇒ `POST /rooms`, store `hostToken` in `sessionStorage` under `riuh:host:<code>`, navigate to `/host/<code>`. Link "Join a game" ⇒ `/play`.
- [ ] **Step 5:** Host screen per phase: lobby (big code, QR of `<origin>/play/<code>` via `qrcode`, player list, "Add bots" 3–8 picker, Start); question (prompt, options, countdown from `remainingMs`, answered count); reveal (bars per option animating to `counts`, correct highlighted); leaderboard (top 5 with score deltas); podium (top 3); banner when `hostConnected` false is not needed on host but player screens show "Waiting for host".
- [ ] **Step 6:** Manual check: `npm run dev -w @riuh/server` + `npm run dev -w web`, click Try a demo, add 5 bots, play to podium. Commit `feat(web): warm-up, landing, host screen`.

### Task 7: Web app — player screens

**Files:**
- Create: `apps/web/app/play/page.tsx`, `apps/web/app/play/[code]/page.tsx`

**Interfaces:**
- Consumes: `useRoom`, `remainingMs` from Task 6.

- [ ] **Step 1:** `/play`: 6-char code input (uppercased, ambiguous chars rejected) ⇒ `/play/<code>`.
- [ ] **Step 2:** `/play/[code]`: if a stored token exists, resume silently; otherwise nickname form. Error copy for `room_not_found`, `room_full`, `nickname_taken`, `game_over`.
- [ ] **Step 3:** Phase views: lobby ("You're in — watch the big screen"); question (large option buttons, disabled after answering, countdown); reveal (right/wrong + points earned); leaderboard (your rank and score); podium; "Waiting for host…" overlay when `hostConnected` is false; "Reconnecting…" when `status === 'reconnecting'`.
- [ ] **Step 4:** Manual check on a real phone on the same Wi-Fi (`next dev -H 0.0.0.0`): lock the phone mid-question, unlock, still in the same seat. Commit `feat(web): player screens`.

### Task 8: End-to-end test

**Files:**
- Create: `e2e/full-game.spec.ts`, `playwright.config.ts` (webServer entries start server on 8787 and web on 3000)
- Modify: root `package.json` script `e2e: playwright test`

- [ ] **Step 1: Write test** `full game with reconnect`: host context clicks Try a demo, reads the code; two player contexts join as `Ana` and `Budi`; host adds 3 bots and starts; both players answer question 1; Budi's page is closed during question 2 and a new page with the same `localStorage` opens `/play/<code>` ⇒ shows `Budi` and the same score; host advances through all questions; all three pages show the podium and Ana/Budi appear in the ranking.
- [ ] **Step 2:** Run `npm run e2e` → PASS (the feature already exists; if it fails, fix the cause in the owning task's code).
- [ ] **Step 3:** Short `README.md`: what it is, how to run (`npm install`, the two dev commands), architecture sketch, the state machine, how cheating is prevented. Commit `test: e2e full game; docs: readme`.

---

## Self-review notes

- Spec items deferred to later plans by design: Postgres/results page, GitHub auth, other question types and their reveals, AI generation, deploy to Render/Vercel.
- Guest demo in step 1 uses multiple choice only; the spec's "all four types" demo arrives with step 3.
