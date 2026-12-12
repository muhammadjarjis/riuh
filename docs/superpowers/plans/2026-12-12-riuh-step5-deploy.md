# Riuh Step 5: Deploy, README, Demo GIF Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Riuh runs publicly at $0: web on Vercel, game server on Render's free web service, Postgres on Neon's free tier, with a README that explains the architecture, the hard parts and how to deploy a copy, and a demo GIF.

**Architecture:** No new features. Task 1 makes the code deployable: the server starts without dev dependencies, the DB client works through a connection pooler, and a Render blueprint describes the server. Task 2 provisions and deploys. The controller guides the user through it, because every account, secret and dashboard click is the user's. Task 3 proves production with a smoke e2e. Task 4 records the demo GIF. Task 5 finishes the README.

**Tech Stack:** existing monorepo (npm workspaces, Next.js 16 on Vercel, Hono + ws server run by tsx, Drizzle + postgres.js), Render Blueprint (`render.yaml`), Neon Postgres, Playwright, ffmpeg (Homebrew) for the GIF.

**Spec:** `docs/superpowers/specs/2026-12-11-riuh-live-quiz-design.md` ("Deploy", "Build order" step 5, "Goals": deployed, README explains the architecture and what broke and how it was fixed).

## Global Constraints

- **Hard constraint: $0 running cost.** Only free plans: Vercel Hobby, Render free web service, Neon free. No step may pick a paid plan, add a paid add-on, or require a card. The exception is Vercel's AI Gateway verification, which the user already did. If a provider demands a card for something, stop and tell the user.
- Moving the game server to a paid always-on host later must need only a deploy change, no code change.
- The web app shows the existing warm-up screen while the Render server wakes, which takes about 1 minute after about 15 minutes idle. Do not change its copy.
- Secrets are the user's. Never print, log, commit or paste them into chat. Production secrets are new values (`openssl rand -hex 32`), not the local `.env` ones. Root `.env` is never read; check only which keys are present.
- Production env must not set `AUTH_DEV_LOGIN` or `RIUH_AI_FAKE`. `createAuth` already throws if `AUTH_DEV_LOGIN=1` on Vercel production.
- Only the production Vercel domain is a supported web origin. Preview deployments are not wired to the game server or OAuth.
- Region: Singapore for Render (`singapore`) and Neon (AWS `ap-southeast-1`), close to Indonesian players. Vercel functions use region `sin1`.
- Node 24 on Render, the same major as local.
- Git: work on branch `feat/step5-deploy`. Merge and push only when the user says so. Render and Vercel deploy from `main` on GitHub, so Task 2 needs Task 1 merged and pushed. The controller asks the user for that merge and push before Task 2.

## Review Focus

1. **A phone joins by QR while the Render server is asleep.** The warm-up screen shows, then the join works without a reload. Covered by Task 3's smoke run against a cold server.
2. **WebSocket over HTTPS.** `WS_URL` must become `wss://…/ws` from an `https://` `NEXT_PUBLIC_SERVER_URL`, and Render must keep the socket open for a whole game. Covered by Task 3's full guest game.
3. **Origin mismatch.** If `WEB_ORIGIN` on Render or `BETTER_AUTH_URL` on Vercel is not exactly the production URL, host actions fail with CORS errors or OAuth `redirect_uri` errors. Covered by Task 2's checklist and Task 3's signed-out checks.
4. **Neon cold start and the pooler.** The first DB query after Neon scales to zero must succeed. Prepared statements must not break through the pooled (PgBouncer, transaction mode) URL. Covered by Task 1's `prepare: false` and Task 3's dashboard check after idle.
5. **Dev-only switches leak into production.** The dev sign-in form or the fake AI model must not appear on the live site. Covered by Task 3's assertion that "Dev sign-in" is absent.

---

### Task 1: Make the code deployable

**Files:**
- Modify: `apps/server/package.json` (move `tsx` from `devDependencies` to `dependencies`)
- Modify: `packages/db/src/client.ts` (`createDb`)
- Modify: `package.json` (root: `"engines": { "node": ">=22" }`)
- Create: `render.yaml`
- Create: `apps/web/vercel.json`
- Modify: `.env.example` (production notes)

**Interfaces:**
- Produces: `createDb(url: string): Db`, same signature, now `drizzle(postgres(url, { prepare: false }), { schema })`. Comment why in one line: Neon's pooled URL runs PgBouncer in transaction mode.
- Produces: `render.yaml` with one service:
  - `type: web`, `name: riuh-server`, `runtime: node`, `plan: free`, `region: singapore`
  - `buildCommand: npm ci`, `startCommand: npm run start -w @riuh/server`, `healthCheckPath: /health`
  - `envVars`: `NODE_VERSION=24`, plus `DATABASE_URL`, `ROOM_SECRET` and `WEB_ORIGIN` with `sync: false`, so the user enters them in the dashboard
- Produces: `apps/web/vercel.json` = `{ "regions": ["sin1"] }`.

- [ ] **Step 1: Prove the server starts from a production install.** In a temporary clone (`git worktree add` under the scratchpad), run `npm ci --omit=dev`. Then run `DATABASE_URL=postgres://localhost:5432/riuh ROOM_SECRET=$(openssl rand -hex 32) PORT=8799 npm run start -w @riuh/server`. Expected before the fix: fails with `tsx: command not found`.
- [ ] **Step 2: Move `tsx` to `dependencies`.** Repeat Step 1. Expected: `curl -s localhost:8799/health` gives `{"ok":true}`. Stop the process and remove the worktree.
- [ ] **Step 3: Add `prepare: false` in `createDb`.** Run `npm test`. Expected: all green (db 19, shared 74, server 77, web 200), because PGlite tests do not go through `createDb`.
- [ ] **Step 4: Add `render.yaml`, `apps/web/vercel.json` and the root `engines`.** In `.env.example`, add a comment block saying which variables go where in production:
  - **Render:** `DATABASE_URL`, `ROOM_SECRET`, `WEB_ORIGIN`.
  - **Vercel:** `DATABASE_URL` (pooled), `ROOM_SECRET` (same value as on Render), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `NEXT_PUBLIC_SERVER_URL`, `AI_GATEWAY_API_KEY`, `AI_GENERATION_ENABLED`.
  - **Never in production:** `AUTH_DEV_LOGIN`, `RIUH_AI_FAKE`.
- [ ] **Step 5: Verify.** Run root `npm test`, web `tsc` and lint, web build, and `npm run e2e` once (green).
- [ ] **Step 6: Commit** `chore: deployable server, pooled DB client, Render blueprint`.

### Task 2: Provision and deploy (controller-guided, user does the account steps)

Not a subagent task. The controller runs it inline with the user, one step at a time, in Indonesian. The controller only runs commands that touch no secret, or that read a secret from a file or variable the user filled in. Each provider step names exactly what to click and type.

Preconditions: Task 1 is merged to `main` and pushed, with the user's word.

- [ ] **Step 1: Neon.** The user signs up with GitHub (free plan, no card) and creates project `riuh` in region AWS Asia Pacific (Singapore). They copy two connection strings: **pooled** (host contains `-pooler`) and **direct**.
- [ ] **Step 2: Migrate.** The user opens a terminal tab the controller starts and runs `DATABASE_URL='<direct string>' npm run db:migrate`, pasting the string themselves. Expected: migrations `0000`–`0002` applied. The controller then checks with the same command, which must report no pending migrations.
- [ ] **Step 3: Secrets.** The user runs `openssl rand -hex 32` twice in their terminal, once for `ROOM_SECRET` and once for `BETTER_AUTH_SECRET`, and keeps the values in a note. They are not pasted in chat.
- [ ] **Step 4: Render.**
  - The user signs up with GitHub (free, no card for a free web service) and chooses New, Blueprint, repo `muhammadjarjis/riuh`.
  - Env values: `DATABASE_URL` is the **direct** string, because the server is a long-lived process. `ROOM_SECRET` is from Step 3. `WEB_ORIGIN` is `https://riuh.vercel.app` for now, corrected in Step 7.
  - After deploy, the controller runs `curl -s https://<render-host>/health`. Expected: `{"ok":true}`, possibly after the cold start.
- [ ] **Step 5: GitHub OAuth app for production.** The user creates a second OAuth app at github.com/settings/developers (the local one keeps working):
  - Homepage `https://<vercel-domain>`.
  - Callback `https://<vercel-domain>/api/auth/callback/github`.
  - The domain comes from Step 6. If it is unknown yet, use the expected one and fix it after Step 6.
- [ ] **Step 6: Vercel.**
  - The user imports the repo as project `riuh` with Root Directory `apps/web`. Framework Next.js is detected, and the install runs from the repo root because of npm workspaces.
  - Production env vars:
    - `DATABASE_URL`: the **pooled** string.
    - `ROOM_SECRET`: the same value as on Render.
    - `BETTER_AUTH_SECRET`: from Step 3.
    - `BETTER_AUTH_URL`: `https://<vercel-domain>`.
    - `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`: from Step 5.
    - `NEXT_PUBLIC_SERVER_URL`: `https://<render-host>`.
    - `AI_GATEWAY_API_KEY`: a **new** key named `riuh-prod` with a $1 monthly budget.
    - `AI_GENERATION_ENABLED`: `1`.
  - Deploy.
- [ ] **Step 7: Close the loop.** If the Vercel domain differs from the guess:
  - Update `WEB_ORIGIN` on Render (it redeploys).
  - Update `BETTER_AUTH_URL` on Vercel.
  - Update the OAuth app's URLs.
  - Redeploy Vercel. `NEXT_PUBLIC_*` is inlined at build, so a change needs a rebuild.
- [ ] **Step 8: Record** the two public URLs in the ledger. They are not secret. The README uses them in Task 5.

### Task 3: Production smoke test

**Files:**
- Create: `e2e/prod/smoke.spec.ts`
- Create: `playwright.prod.config.ts` (no `webServer`, `baseURL` from `PROD_URL`, `testDir: 'e2e/prod'`, one worker, test timeout 180 s to cover a cold start)
- Modify: `package.json` (root script `"e2e:prod": "playwright test -c playwright.prod.config.ts"`)
- Modify: `playwright.config.ts` (`testIgnore: 'prod/**'` so the local run never hits production)

**Interfaces:**
- Consumes: `PROD_URL` (the Vercel production URL from Task 2).

- [ ] **Step 1: Write `smoke.spec.ts`** with three tests. Copy strings exactly from the current UI files.
  - `guest demo plays to the podium`: open `/`, start the guest demo, and wait for the warm-up text "Waking the server…" to disappear if it shows. Join the room code from a second browser context as a player. Answer every question with the first option. Expect the podium on the host page and the player's final rank on the player page.
  - `signed-out host routes go to sign-in`: `/dashboard` and `/quizzes/generate` both end at `/signin`.
  - `no dev switches in production`: `/signin` shows "Sign in with GitHub" and has no "Dev sign-in" heading.
- [ ] **Step 2: Run** `PROD_URL=https://<vercel-domain> npm run e2e:prod` once right after a deploy, and once after the Render server has slept (at least 16 minutes idle). Expected: both green. The second run shows the warm-up screen.
- [ ] **Step 3: Manual checks with the user in the built-in browser pane.** No automated test can sign in with GitHub.
  - The user signs in with GitHub on production.
  - They create and save a short quiz, host it, and join from their phone by QR.
  - They run one AI generation (topic) and check the draft banner.
  - They open the results page after the game.
  - The controller records each pass or fail in the ledger.
- [ ] **Step 4: Verify** that local `npm run e2e` still runs only the local specs (green). **Commit** `test: production smoke e2e`.

### Task 4: Demo GIF

**Files:**
- Create: `scripts/record-demo.ts` (Playwright script, run with tsx, not part of `npm test`)
- Create: `docs/demo.gif`

**Interfaces:**
- Consumes: `PROD_URL`. The script records a guest demo game with Playwright's `recordVideo`: the host view at 1280×720 and one player view at 390×844, side by side. It writes `.webm` files to the scratchpad.

- [ ] **Step 1: Install ffmpeg.** Run `brew install ffmpeg` (free) after the user's yes, because it installs software on their Mac.
- [ ] **Step 2: Write `scripts/record-demo.ts`.** It plays one guest game against `PROD_URL`: lobby with bots, two questions with reveals, then the podium.
- [ ] **Step 3: Combine and convert.**
  - Use ffmpeg `hstack` to put the host and player videos side by side, at 12 fps, width 960, with a two-pass palette.
  - Output `docs/demo.gif`, 25 s at most and 8 MB at most.
  - Check with `ls -lh docs/demo.gif`, and look at a few frames by extracting PNGs with ffmpeg and reading them.
- [ ] **Step 4: Commit** `docs: demo GIF`.

### Task 5: README

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Top of the README.**
  - Live link (Vercel URL), the GIF, and a one-line pitch.
  - A "Try it" line: the guest demo needs no account, and the first load may show "Waking the server…" for about a minute because of free hosting.
- [ ] **Step 2: Add a "Deploy your own" section.**
  - Neon, then Render Blueprint, then Vercel (Root Directory `apps/web`), then the GitHub OAuth app.
  - An env table: variable, where it goes, and pooled vs direct `DATABASE_URL`.
  - Why the order matters (`NEXT_PUBLIC_SERVER_URL` is inlined at build).
  - That only the production domain is a supported origin.
  - That moving the server to an always-on host only changes `NEXT_PUBLIC_SERVER_URL` and `WEB_ORIGIN`.
- [ ] **Step 3: Add a "What broke and how it was fixed" section.** The spec's goal requires it. Write 5–7 short entries, taken only from this repo's history: `git log --oneline` fix commits, and the rulings and review findings recorded in commit messages. Examples of the kind that exist:
  - Map tile errors before load.
  - iOS keyboard missing a minus key.
  - React 19 resetting the generate form after an error.
  - The global AI limit race, fixed with an advisory lock.
  - Prompt delimiters.
  - Plus anything Task 2 or 3 turns up in production.

  Do not invent incidents.
- [ ] **Step 4: Update the "Keeping it at $0" note for hosting** (Vercel Hobby, Render free sleep, Neon free scale to zero). Mark the Roadmap's step 5 as done.
- [ ] **Step 5: Verify** that every claim matches the code or the live site. Check that the links work with `curl -sI` on the live URL, and that the GIF path renders on GitHub after push. **Commit** `docs: readme step 5`.
