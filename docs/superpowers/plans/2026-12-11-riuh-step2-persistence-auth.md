# Riuh Step 2: Persistence and Host Auth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A host signs in with GitHub, builds and edits their own multiple-choice quizzes, hosts a live game from one, and afterwards opens a results page for that saved game.

**Architecture:** A new `packages/db` workspace holds the Drizzle schema, migrations and small query functions, used by both apps. The web app owns auth (Better Auth, GitHub provider) and quiz CRUD (server actions). To host a saved quiz, a server action signs a 60-second room token (HS256, shared `ROOM_SECRET`). The browser POSTs it to the game server's `/rooms`, which verifies it, loads the quiz from Postgres, snapshots it into the room, and writes the finished game (bots excluded) when the room reaches the podium. Unauthenticated `/rooms` keeps serving the guest demo exactly as in step 1.

**Tech Stack:** Postgres 17 (local: Homebrew; production later: Neon free tier), Drizzle ORM + drizzle-kit, `postgres` (postgres.js) driver, PGlite (`@electric-sql/pglite`) for in-process DB tests, Better Auth (GitHub provider, Drizzle adapter), `hono/jwt`, Next.js 16 server actions, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-11-riuh-live-quiz-design.md` (build order step 2). Step 1 plan for context: `docs/superpowers/plans/2026-12-11-riuh-step1-realtime-core.md`.

## Global Constraints

- Everything from step 1 still holds: server-authoritative clock and scoring, zod validation at every trust boundary, guest "Try a demo" works with no login and no database writes.
- Next.js 16 in this repo has breaking changes: read the relevant guide in `apps/web/node_modules/next/dist/docs/` (or root `node_modules/next/dist/docs/`) before writing Next code (server actions, route handlers, `proxy`/middleware, `cookies()`, `params` as Promise).
- One env file: root `.env` (git-ignored), with a committed root `.env.example` listing every variable. Server dev/start scripts use `tsx --env-file-if-exists=../../.env`; `apps/web/next.config.ts` calls `process.loadEnvFile` on `../../.env` when it exists; drizzle config does the same.
- Env vars: `DATABASE_URL` (local default in example: `postgres://localhost:5432/riuh`), `ROOM_SECRET` (≥ 32 chars, shared by web and server), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (`http://localhost:3000`), `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `AUTH_DEV_LOGIN` (`1` enables the dev sign-in; never set in production), plus step 1's `WEB_ORIGIN`, `NEXT_PUBLIC_SERVER_URL`, `PORT`.
- Auth library is **Better Auth** (Auth.js is now maintained by the Better Auth team, which recommends Better Auth for new projects). Hosts sign in with GitHub. Players never have accounts.
- Dev sign-in: when `AUTH_DEV_LOGIN=1`, Better Auth's `emailAndPassword` is enabled and the sign-in page shows a "Dev sign-in" form. When it is unset the email endpoints are not mounted and the form is not rendered. The auth module throws at startup if `AUTH_DEV_LOGIN=1` and `VERCEL_ENV === 'production'`.
- Room token: HS256 JWT signed with `ROOM_SECRET`, claims `{ sub: userId, quizId, exp }`, `exp` = now + 60 s. Server rejects a missing secret, bad signature, expiry, or a quiz not owned by `sub` with HTTP 401 `{ error: 'unauthorized' }` (no detail about which check failed). `POST /rooms` with no `Authorization` header = guest demo room, unchanged.
- Quiz validation lives in `packages/shared` (`quizInputSchema`) and is used by both the editor actions and the server: title 1–80 chars (trimmed), 1–30 questions; multiple choice: prompt 1–200 chars, 2–4 options of 1–80 chars each, `correctIndex` within options, `timeLimitMs` one of `10000 | 20000 | 30000 | 45000 | 60000`.
- Every quiz/game read or write is filtered by the signed-in user's id; another user's id in a URL or action returns 404 (never 403, never the data).
- Saved games: written once, when the room first enters `podium`, only for rooms created with a room token, only if at least one question started. Bots are excluded; saved ranks are recomputed among real players with `rankPlayers`. The game row stores the quiz snapshot (JSON) as played, so later edits do not change past results. Answers are written at game end, not per question.
- A DB failure while saving a game is logged (`console.error`) and never crashes the process or changes the live room.
- UI language English. Reuse step 1's visual identity (paper `#F6F1E7`, ink `#111`, accent `#FF4A1C`, existing `.btn` classes, `OptionBadge`).

## Review Focus

1. Host edits or deletes a quiz while a game from it is running or after it was saved: the running game and the results page keep the snapshot. (Tasks 2, 5, 6)
2. Another user's quiz or game id in a URL, a server action argument, or a room token `quizId`: 404 / 401, no data. (Tasks 3, 5, 6)
3. Forged, expired, or secret-less room tokens are rejected, while the guest demo still works. (Task 3)
4. Host ends the game early with `host:end`: the saved game holds only the questions that started; a lobby-only game saves nothing. (Task 2)
5. A real player who never answers still appears in saved results with 0 points; a nickname that left mid-game is kept. (Task 2)

---

### Task 1: `packages/db` — schema, migrations, quiz validation

**Files:**
- Create: `packages/db/package.json` (`@riuh/db`, TS source, no build step, same pattern as `@riuh/shared`), `packages/db/src/schema.ts`, `packages/db/src/client.ts`, `packages/db/src/quizzes.ts`, `packages/db/src/index.ts`, `packages/db/drizzle.config.ts`, `packages/db/drizzle/*` (generated), `packages/db/test/helpers.ts`, `packages/db/test/quizzes.test.ts`
- Create: `packages/shared/src/quiz-input.ts`, `packages/shared/test/quiz-input.test.ts`; Modify: `packages/shared/src/index.ts`
- Create: `.env.example`; Modify: root `package.json` (scripts `db:generate`, `db:migrate`)

**Interfaces:**
- Produces: `quizInputSchema` / `QuizInput` (= `Quiz` shape) from `@riuh/shared`.
- Produces from `@riuh/db`: tables `user`, `session`, `account`, `verification` (Better Auth's schema for its Drizzle adapter, generated or hand-written to match), `quizzes`, `questions`, `games`, `gamePlayers`, `answers`; `createDb(url: string)` (postgres.js); `type Db`; `createTestDb(): Promise<Db>` (PGlite in-process with migrations applied, test helper exported from `@riuh/db/test-helpers`); `listQuizzes(db, ownerId)`, `getQuiz(db, ownerId, quizId): Promise<(Quiz & { id: string }) | null>`, `createQuiz(db, ownerId, input: QuizInput): Promise<string>`, `updateQuiz(db, ownerId, quizId, input): Promise<boolean>` (replaces all questions in one transaction), `deleteQuiz(db, ownerId, quizId): Promise<boolean>`.
- Table columns: `quizzes(id uuid pk, ownerId → user.id cascade, title, draft bool default false, createdAt, updatedAt)`; `questions(id uuid pk, quizId → quizzes cascade, position int, type text, prompt text, payload jsonb, timeLimitMs int, unique(quizId, position))` where multiple-choice payload is `{ options, correctIndex }`; `games(id uuid pk, hostId → user.id cascade, quizId → quizzes set null nullable, quiz jsonb, startedAt, endedAt)`; `gamePlayers(id uuid pk, gameId → games cascade, nickname, finalScore int, rank int, totalAnswerMs int)`; `answers(id uuid pk, gameId → games cascade, questionIndex int, gamePlayerId → gamePlayers cascade, value jsonb, receivedAt timestamptz, points int)`.

- [ ] **Step 1: Failing tests for `quizInputSchema`**: accepts the step 1 `demoQuiz`; rejects 1 option, 5 options, `correctIndex: 4` with 4 options, `timeLimitMs: 15000`, empty title after trim, 31 questions, an 81-char option.
- [ ] **Step 2: Implement `quizInputSchema`** (zod v4, same style as `protocol.ts`); tests pass.
- [ ] **Step 3: Failing DB tests (PGlite)**: `createQuiz` then `getQuiz` round-trips the quiz with questions in order; `getQuiz` with another owner id returns `null`; `updateQuiz` replacing 3 questions with 2 leaves exactly 2 in the new order; `updateQuiz`/`deleteQuiz` with another owner return `false` and change nothing; `listQuizzes` returns only the owner's quizzes, newest `updatedAt` first, with question counts.
- [ ] **Step 4: Schema, `drizzle-kit generate`, query functions**; DB tests pass.
- [ ] **Step 5: Migrate the local database**: `createdb riuh` (Homebrew Postgres is already running), copy `.env.example` to `.env`, `npm run db:migrate` succeeds.
- [ ] **Step 6: Commit** `feat(db): schema, migrations, quiz queries`.

### Task 2: Room records results; server saves finished games

**Files:**
- Modify: `apps/server/src/room.ts`, `apps/server/src/registry.ts`
- Create: `packages/db/src/games.ts` (`saveFinishedGame`, `getGame`, `listGames`), `packages/db/test/games.test.ts`, `apps/server/test/room-results.test.ts`

**Interfaces:**
- Produces in server: `type GameResult = { startedAt: number; endedAt: number; questionsPlayed: number; players: Array<{ id: string; nickname: string; score: number; totalAnswerMs: number }>; answers: Array<{ questionIndex: number; playerId: string; choice: number; receivedAt: number; points: number }> }`; `Room.onFinished: (result: GameResult) => void` (called at most once, on first entry to `podium`, only if a question started; bots excluded from `players` and `answers`).
- `registry.create(quiz, owner?: { userId: string; quizId: string })`: when `owner` is set, `onFinished` calls `saveFinishedGame` with a `db` injected into `createRegistry` deps (`deps.saveGame?: (owner, quiz, result) => Promise<void>`); errors are caught and logged.
- `@riuh/db`: `saveFinishedGame(db, { hostId, quizId, quiz, result }): Promise<string>` (one transaction; ranks via `rankPlayers` among real players); `getGame(db, hostId, gameId)` returning `{ id, quiz, startedAt, endedAt, questionsPlayed, players: ranked, perQuestion: Array<{ counts: number[]; correctIndex: number }> } | null`; `listGames(db, hostId)` newest first with title, player count, endedAt.

- [ ] **Step 1: Failing room tests (fake clock from step 1 tests)**: full game with 2 players + 2 bots ⇒ `onFinished` called once with 2 players and only their answers; `host:end` during question 2 of 6 ⇒ `questionsPlayed` 2; `end()` in lobby ⇒ `onFinished` not called; a player who never answers appears with score 0; `next()` from podium to ended does not call it again.
- [ ] **Step 2: Implement** (record answers in `finishQuestion`; `receivedAt = questionStart + elapsedMs`); room tests pass, step 1 room tests still pass.
- [ ] **Step 3: Failing DB tests**: `saveFinishedGame` then `getGame` returns ranked players, per-question counts, and the quiz snapshot even after `updateQuiz` changes the quiz; tied scores share rank and order by `totalAnswerMs`; `getGame` for another host ⇒ `null`; deleting the quiz keeps the game (`quizId` null).
- [ ] **Step 4: Implement `games.ts` and registry wiring**; tests pass; a registry test with a failing `saveGame` logs and does not throw.
- [ ] **Step 5: Commit** `feat(server): save finished games`.

### Task 3: Signed room creation

**Files:**
- Modify: `apps/server/src/transport.ts`, `apps/server/src/index.ts`, `apps/server/package.json` (add `@riuh/db`, env-file flags)
- Create: `apps/server/src/room-token.ts` (`verifyRoomToken(token, secret): Promise<{ userId: string; quizId: string } | null>` with `hono/jwt`), `apps/server/test/rooms-auth.test.ts`. Task 5's `apps/web/lib/room-token.ts` signs with the same algorithm and claims.

**Interfaces:**
- `startServer({ port, db?, roomSecret? })`. `POST /rooms`: no `Authorization` ⇒ demo room (201); `Bearer <token>` ⇒ verify ⇒ `getQuiz(db, sub, quizId)` ⇒ `registry.create(quiz, { userId: sub, quizId })` (201 `{ code, hostToken }`); any failure ⇒ 401 `{ error: 'unauthorized' }`. CORS allows the `Authorization` header from `WEB_ORIGIN`.
- `index.ts` builds `db` from `DATABASE_URL` when set; without it the server still runs demo-only.

- [ ] **Step 1: Failing tests** (PGlite db, real HTTP like step 1 transport tests): valid token ⇒ 201 and the host screen snapshot shows the saved quiz's title and question count; expired token ⇒ 401; wrong secret ⇒ 401; `quizId` owned by another user ⇒ 401; server started without `roomSecret` + any token ⇒ 401; no header ⇒ demo room (6 questions).
- [ ] **Step 2: Implement**; tests pass; step 1 transport tests unchanged and passing.
- [ ] **Step 3: Commit** `feat(server): signed room creation for saved quizzes`.

### Task 4: Web auth (Better Auth + GitHub + dev sign-in)

**Files:**
- Modify: `apps/web/package.json` (add `better-auth`, `@riuh/db`), `apps/web/next.config.ts` (env loading)
- Create: `apps/web/lib/auth.ts`, `apps/web/lib/auth-client.ts`, `apps/web/lib/db.ts`, `apps/web/app/api/auth/[...all]/route.ts`, `apps/web/app/signin/page.tsx`, `apps/web/components/UserMenu.tsx`, `apps/web/lib/session.ts` (`requireUser(): Promise<{ id: string; name: string }>` redirecting to `/signin`)
- Modify: `apps/web/app/page.tsx` (add "Sign in to host your own quiz" / "My quizzes" link, keep "Try a demo" as the primary action)

- [ ] **Step 1: Read** Better Auth's Next.js + Drizzle adapter docs (installed package README/docs or better-auth.com) and the Next 16 route handler / cookies docs; note any schema difference from Task 1's auth tables and fix Task 1's schema with a migration if needed.
- [ ] **Step 2: Failing test** `apps/web/lib/auth.test.ts`: building the auth config with `AUTH_DEV_LOGIN=1` and `VERCEL_ENV=production` throws; without `AUTH_DEV_LOGIN` email/password is disabled.
- [ ] **Step 3: Implement**; GitHub button always shown (disabled with a note when `GITHUB_CLIENT_ID` is unset); dev form only with `AUTH_DEV_LOGIN=1` (sign up on first use). Test passes; `npm run build -w web` clean.
- [ ] **Step 4: Manual check in the browser pane** with `AUTH_DEV_LOGIN=1`: dev sign-in ⇒ landing shows "My quizzes"; sign out works. Record it in the report.
- [ ] **Step 5: Commit** `feat(web): host sign-in`.

### Task 5: Dashboard, quiz editor, host a saved quiz

**Files:**
- Create: `apps/web/app/dashboard/page.tsx`, `apps/web/app/quizzes/new/page.tsx`, `apps/web/app/quizzes/[id]/edit/page.tsx`, `apps/web/app/quizzes/actions.ts` (server actions), `apps/web/components/editor/QuizEditor.tsx` (client), `apps/web/components/HostQuizButton.tsx`, `apps/web/lib/room-token.ts`, `apps/web/lib/editor.ts` + `apps/web/lib/editor.test.ts` (pure editor state helpers)
- Modify: `apps/web/components/DemoButton.tsx` only if sharing the POST-and-redirect code with `HostQuizButton` (extract `openRoom(headers?)` into `apps/web/lib/rooms.ts`)

**Interfaces:**
- Server actions (each starts with `requireUser()`, validates with `quizInputSchema`, returns `{ ok: true, id } | { ok: false, errors }` and never throws validation errors to the client): `saveQuiz(id: string | null, input)`, `deleteQuiz(id)`, `createRoomToken(quizId): Promise<string | null>` (null if not owned).
- Editor state helpers (pure, unit-tested): `addQuestion`, `removeQuestion`, `moveQuestion(state, index, -1 | 1)`, `setOption`, `addOption` (max 4), `removeOption` (min 2, keeps `correctIndex` pointing at the same option or 0).
- `HostQuizButton`: calls `createRoomToken`, then POSTs `${SERVER_URL}/rooms` with `Authorization: Bearer`, stores `riuh:host:<code>` in sessionStorage, routes to `/host/<code>`; wrapped by the existing `WarmUp` on the dashboard.

- [ ] **Step 1: Failing editor-helper tests**: removing the correct option keeps the answer on the same text or falls back to 0; `addOption` at 4 is a no-op; `moveQuestion` at the edges is a no-op.
- [ ] **Step 2: Implement helpers, actions, pages.** Dashboard lists quizzes (title, question count, updated) with Edit / Host / Delete (confirm), plus "New quiz" and a "Past games" list from `listGames` linking to `/games/<id>`. Editor shows field errors from the action. Tests pass.
- [ ] **Step 3: Manual check in the browser pane**: create a 2-question quiz, edit it, host it, see its title and 2 questions on the host lobby; open `/quizzes/<someone else's id>/edit` ⇒ 404.
- [ ] **Step 4: Commit** `feat(web): quiz editor and hosting saved quizzes`.

### Task 6: Results page

**Files:**
- Create: `apps/web/app/games/[id]/page.tsx`, `apps/web/components/results/*`

- [ ] **Step 1: Implement** `/games/[id]` (server component, `requireUser()`, `getGame` ⇒ `notFound()` when null): header with quiz title and date, final ranking (all real players, shared ranks shown), then per question: prompt, options with `OptionBadge`, count bars, correct option marked (not by colour only). Questions that never started are not listed.
- [ ] **Step 2: Manual check**: finish a hosted game with one phone-sized player tab and bots; results show the player only, correct counts; edit the quiz afterwards and reload ⇒ results unchanged.
- [ ] **Step 3: Commit** `feat(web): game results page`.

### Task 7: End-to-end test and README

**Files:**
- Create: `e2e/host-saved-quiz.spec.ts`, `e2e/global-setup.ts` (create/migrate/truncate database `riuh_e2e`)
- Modify: `playwright.config.ts` (webServer env: `DATABASE_URL=postgres://localhost:5432/riuh_e2e`, `AUTH_DEV_LOGIN=1`, test `ROOM_SECRET`, `BETTER_AUTH_SECRET`), `README.md`

- [ ] **Step 1: Write the e2e**: dev sign-in ⇒ new quiz with 2 questions ⇒ host it ⇒ one player context joins as "Ana", plus 3 bots ⇒ Ana answers question 1 correctly and skips question 2 ⇒ podium ⇒ dashboard "Past games" ⇒ results page lists exactly one player "Ana" with rank 1 and shows counts for both questions. Existing `full-game.spec.ts` still passes (guest demo, no DB writes).
- [ ] **Step 2: Run `npm run e2e` until green, then twice more.** Root `npm test` exit 0; tsc for web and server; `npm run lint -w web`; `npm run build -w web`.
- [ ] **Step 3: README**: local setup (Homebrew Postgres, `createdb riuh`, `.env` from `.env.example`, `npm run db:migrate`, creating a GitHub OAuth App with callback `http://localhost:3000/api/auth/callback/github`, or `AUTH_DEV_LOGIN=1`), the room-token handshake as a small sequence diagram, data model table, what is saved and when, why bots are excluded.
- [ ] **Step 4: Commit** `test(e2e): host a saved quiz; docs: readme step 2`.
