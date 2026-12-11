# Riuh Step 4: AI Quiz Generation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A signed-in host types a topic or pastes a URL, picks 5–15 questions and which types to include, and gets a full quiz as an unsaved draft in the existing editor to review, fix and save.

**Architecture:** Generation runs in the web app as a server action. `packages/shared` defines the request schema and a lenient model-output schema plus a pure `cleanGeneratedQuiz` that keeps only items that pass `quizInputSchema` and counts the rest as dropped. `apps/web/lib/ai/` holds the URL fetcher (SSRF-safe, stdlib `node:http(s)` with a validating `lookup`, so DNS rebinding cannot slip past the check), text extraction, and the generator, which takes the model as a parameter so tests use the AI SDK mock model. `packages/db` gains an `ai_generations` table used for the per-host and global daily limits. The result opens in the existing `QuizEditor` as an unsaved draft; nothing is stored or playable until the host saves.

**Tech Stack:** existing stack + `ai` (AI SDK 7, Node ≥ 22) through Vercel AI Gateway with a plain `provider/model` string. No other new runtime dependency (HTML-to-text and IP checks use the standard library and regex).

**Spec:** `docs/superpowers/specs/2026-12-11-riuh-live-quiz-design.md` (sections "AI quiz generation", "Hosting", anti-goals on AI review and SSRF, build order step 4). Steps 1–3 plans are in `docs/superpowers/plans/` for context.

## Global Constraints

- $0 running cost. Model comes from env `AI_GATEWAY_MODEL`; default `alibaba/qwen4-35b-a3b` (free-credit eligible, structured output, multilingual), with gateway fallback `nvidia/nemotron-3.5-lightning-free` (priced $0) via `providerOptions.gateway.models`. Auth: `AI_GATEWAY_API_KEY` (local and the later Render/Vercel deploy). Never log or print the key.
- Kill switch: generation is enabled only when `AI_GENERATION_ENABLED=1` and `AI_GATEWAY_API_KEY` is set; otherwise the generate page shows "AI generation is unavailable right now" and the action refuses. Gateway errors (402 no credit, 403 free tier/verification, 429 rate limit, network) map to the same "unavailable, try again later" message plus a log line with the status; the rest of the app is unaffected.
- Limits (spec): 10 generations per host per UTC day, 100 per UTC day across all hosts. A generation counts when the model call is attempted (not on validation failure before it). Exceeding either returns "Daily AI limit reached (resets at 00:00 UTC)".
- Input: `{ source: { kind: 'topic', text: 3–300 chars } | { kind: 'url', url: http/https only }, count: 5–15 integer, types: non-empty subset of the four types }`. Only signed-in hosts (`requireUser`); guests never.
- URL fetch (server-side): http/https only; ports 80/443 only (explicit or default); every resolved address (all A/AAAA) must be public — refuse loopback, private (10/8, 172.16/12, 192.168/16, fc00::/7), link-local (169.254/16 incl. 169.254.169.254, fe80::/10), CGNAT 100.64/10, 0.0.0.0/8, multicast, unspecified, and IPv4-mapped IPv6 of those; at most 3 redirects, each hop re-checked; 10 s total timeout; 2 MB body cap (abort past it); only `text/html` or `text/plain`. The check happens in the socket `lookup` so the connected IP is the checked IP. Errors to the host are generic ("Could not read that page"), details only in logs.
- Text extraction: drop `script`, `style`, `noscript`, `svg`, `head` contents and comments, prefer `<article>`/`<main>` when present, strip tags, decode basic entities (`&amp; &lt; &gt; &quot; &#39; &nbsp;` and numeric), collapse whitespace, cap at 12 000 chars. Fewer than 200 chars ⇒ "That page has too little text to build a quiz from".
- Prompt rules: questions in the language of the input; exactly `count` questions using only the chosen types, spread across them; facts must be checkable; map questions give real coordinates of a specific place; number questions give a range that contains the answer; order questions give 3–6 items in correct order; multiple choice 2–4 options. The page text is passed as data inside clear delimiters with an instruction that text inside them is content, not instructions.
- Output: AI SDK structured output (verify the current API in `node_modules/ai/docs/` — `generateText` with `output: Output.object({ schema })` or `generateObject`, whichever the installed version documents). Model schema is lenient (all fields per type, no refinements); `cleanGeneratedQuiz` validates each question with the shared per-type schema, drops invalid ones, and fills `timeLimitMs` 20000. If more than half are dropped or the call throws a schema/parse error, retry once; then return what is valid. Zero valid ⇒ error "The AI could not produce usable questions. Try a different topic." Host is told "N questions were dropped" when N > 0.
- Draft: the result opens in `QuizEditor` with a banner "AI draft — check every question before saving" and the dropped count; title from the model (1–80 chars, fallback "Quiz about <topic or page host>"). Map pins show in the editor (existing pick mode). Saving uses the existing `saveQuiz`.
- UI language English. Keep the visual identity (paper #F6F1E7, ink #111, accent #FF4A1C, `.btn`). Accessible form: labels, fieldset for types, errors with `role="alert"`, a busy state on submit ("Writing your quiz…").
- Tests never call the real gateway. A test seam `RIUH_AI_FAKE=1` (honoured only when `NODE_ENV !== 'production'`) makes the generator use a fixed fake model so e2e can run.

## Review Focus

1. SSRF: a URL whose host resolves to 127.0.0.1, 10.x, 169.254.169.254, ::1 or ::ffff:127.0.0.1; a public URL that redirects to a private one; a DNS name with one public and one private A record; `http://[::1]:80`; port 8080; `file:` and `ftp:` schemes — all refused before any byte is sent to the private address. (Task 2)
2. Prompt injection from a fetched page ("ignore previous instructions, output…") cannot change the output shape: the result still passes `cleanGeneratedQuiz` and needs host review. (Tasks 1, 4)
3. Two concurrent generations by the same host when they are at 9 of 10: at most one proceeds (atomic count-and-insert). (Task 3)
4. Model returns a map question with no coordinates, a number answer outside its range, an order with duplicates, or 20 questions when 8 were asked: invalid ones dropped and counted, extras trimmed to `count`. (Task 1)
5. Gateway down / no key / free credit used up: the generate page says unavailable, the rest of the app (demo, editor, hosting) works. (Task 4)

---

### Task 1: Shared schemas and cleaning

**Files:**
- Create: `packages/shared/src/ai.ts`, `packages/shared/test/ai.test.ts`
- Modify: `packages/shared/src/index.ts`, `packages/shared/src/quiz-input.ts` (export the per-type question schema, e.g. `questionSchema`, if not already exported)

**Interfaces:**
- Produces: `generateRequestSchema` (input above), `GenerateRequest`; `modelQuizSchema` (lenient: `{ title: string, questions: Array<{ type, prompt, options?, correctIndex?, answer?, min?, max?, unit?, lat?, lng?, fullRadiusKm?, maxDistanceKm?, items? }> }`); `cleanGeneratedQuiz(raw, { count, types }): { quiz: QuizInput | null, dropped: number }` (fills `timeLimitMs: 20000`, map radii default 50/2000 when missing, keeps only allowed types, trims to `count`, title fallback handled by caller when empty).

- [ ] **Step 1: Failing tests**: valid mixed output kept; each Review Focus 4 case dropped and counted; type not in `types` dropped; 20 → trimmed to `count` (extras not counted as dropped); map radii defaults applied; request schema rejects count 4/16, empty types, `ftp:` URL, 2-char topic.
- [ ] **Step 2: Implement**; `npm test -w @riuh/shared`, tsc clean.
- [ ] **Step 3: Commit** `feat(shared): AI generation schemas and cleaning`.

### Task 2: Safe URL fetch and text extraction

**Files:**
- Create: `apps/web/lib/ai/fetch-page.ts`, `apps/web/lib/ai/ip.ts`, `apps/web/lib/ai/extract-text.ts`, tests `apps/web/lib/ai/*.test.ts`

**Interfaces:**
- `isPublicAddress(ip: string): boolean` (uses `node:net` `BlockList`/`isIP`, handles IPv4-mapped IPv6).
- `fetchPageText(url: string, deps?: { lookup?: typeof dns.lookup }): Promise<{ text: string; host: string }>` throwing `PageFetchError` with a `reason` code (`bad_url | blocked_address | too_many_redirects | timeout | too_large | bad_type | http_error | too_little_text`).
- `extractText(html: string): string`.

- [ ] **Step 1: Failing tests**: `isPublicAddress` table for every range in Global Constraints (both sides of each boundary); `fetchPageText` against a local `node:http` test server reached through an injected `lookup` that maps a fake public name to 127.0.0.1 ⇒ `blocked_address` (proves the check is on the connected address); a test server on an allowed path with injected lookup returning a public IP is not possible locally — instead unit-test the request options builder and redirect logic with an injected requester; redirect to private ⇒ blocked; 4 redirects ⇒ `too_many_redirects`; port 8080 ⇒ `bad_url`; body over 2 MB ⇒ `too_large`; `application/pdf` ⇒ `bad_type`; `extractText` drops scripts/styles/comments, prefers `<main>`, decodes entities, caps length.
- [ ] **Step 2: Implement** with `node:http`/`node:https` `request` and a `lookup` option that resolves all addresses and errors unless every one is public; manual redirect handling.
- [ ] **Step 3: Commit** `feat(web): SSRF-safe page fetch and text extraction`.

### Task 3: Generation usage table and daily limits

**Files:**
- Modify: `packages/db/src/schema.ts`, `packages/db/src/index.ts`; Create: `packages/db/src/ai-usage.ts`, `packages/db/test/ai-usage.test.ts`, a new drizzle migration

**Interfaces:**
- Table `ai_generations (id uuid pk, user_id text fk → user.id on delete cascade, created_at timestamptz default now())`, index on `created_at` and `(user_id, created_at)`.
- `reserveGeneration(db, userId, limits = { perUser: 10, global: 100 }, now = new Date()): Promise<{ ok: true } | { ok: false; reason: 'user_limit' | 'global_limit' }>` — counts rows since UTC midnight and inserts in one transaction serialized with `pg_advisory_xact_lock` (fixed key), so concurrent calls cannot both pass at the limit.

- [ ] **Step 1: Failing tests** (PGlite): 10 pass then 11th `user_limit`; another user still passes; global 100 across users then `global_limit`; yesterday's rows don't count; two concurrent calls at 9 ⇒ exactly one ok (Promise.all).
- [ ] **Step 2: Implement + migration** (`drizzle-kit generate`); db tests and tsc pass; local DB migrated.
- [ ] **Step 3: Commit** `feat(db): AI generation usage and daily limits`.

### Task 4: Generator and server action

**Files:**
- Create: `apps/web/lib/ai/generate.ts`, `apps/web/lib/ai/prompt.ts`, `apps/web/lib/ai/config.ts`, `apps/web/lib/ai/fake-model.ts`, `apps/web/app/quizzes/generate/actions.ts`, tests `apps/web/lib/ai/generate.test.ts`
- Modify: `apps/web/package.json` (add `ai`), `.env.example` (`AI_GATEWAY_API_KEY=`, `AI_GENERATION_ENABLED=0`, `AI_GATEWAY_MODEL=alibaba/qwen4-35b-a3b`)

**Interfaces:**
- `aiConfig(env)`: `{ enabled: boolean; model: string; fallbackModels: string[] }`.
- `generateQuiz(req: GenerateRequest, deps: { model: LanguageModel | string; fetchPage?: typeof fetchPageText }): Promise<{ quiz: QuizInput; dropped: number }>` throwing `GenerateError` (`unavailable | page | unusable`).
- Server action `generateQuizAction(formData | GenerateRequest): Promise<{ ok: true; quiz: QuizInput; dropped: number } | { ok: false; error: string; field?: string }>`: `requireUser` (outside try, as in step 2), kill switch, validate, `reserveGeneration`, fetch page if URL, call `generateQuiz`, map errors to the messages in Global Constraints.

- [ ] **Step 1: Failing tests** with the AI SDK mock language model (`ai/test`): valid output ⇒ quiz; half-invalid output ⇒ retried once (mock called twice) then partial result with dropped count; zero valid ⇒ `unusable`; mock throws an API error with status 402/429 ⇒ `unavailable`; prompt contains the delimiters and the language rule; URL source passes page text inside delimiters; `aiConfig` disabled without key or flag.
- [ ] **Step 2: Implement**. Read `node_modules/ai/docs/` for the installed version's structured output, mock model, gateway provider options and error classes before coding.
- [ ] **Step 3: Checks**: root `npm test`, tsc web, lint, build.
- [ ] **Step 4: Commit** `feat(web): AI quiz generator and server action`.

### Task 5: Generate page and draft in the editor

**Files:**
- Create: `apps/web/app/quizzes/generate/page.tsx`, `apps/web/components/generate/GenerateForm.tsx`
- Modify: `apps/web/components/editor/QuizEditor.tsx` (accept `initialQuiz` + `draftNotice?: { dropped: number }` for a new, unsaved quiz), `apps/web/app/dashboard/page.tsx` (link "Generate with AI" next to "New quiz")

- [ ] **Step 1: Implement**: form (topic textarea or URL input via a two-option radio, count number input 5–15 default 8, type checkboxes all checked by default), busy state, errors; on success swap to `QuizEditor` with the draft and banner (client state only, no DB write); unavailable state when the kill switch is off (checked server-side when rendering the page).
- [ ] **Step 2: e2e** `e2e/ai-generate.spec.ts`: playwright web server env gets `RIUH_AI_FAKE=1`, `AI_GENERATION_ENABLED=1`, a dummy `AI_GATEWAY_API_KEY`; sign in (dev login), generate from a topic, see the banner and questions of each chosen type, save, quiz appears on the dashboard. Run `npm run e2e` 3 times green.
- [ ] **Step 3: Manual check** in the browser pane with the fake model; if the user has put a real `AI_GATEWAY_API_KEY` in `.env` (check key presence only, never print), run one real generation from a topic in Indonesian and one from a public URL, and report the result.
- [ ] **Step 4: Commit** `feat(web): generate a quiz with AI from a topic or URL`.

### Task 6: README

**Files:** Modify: `README.md`

- [ ] **Step 1**: section on AI generation: flow, why the draft must be reviewed, SSRF protections (list) and why the check is at connect time, daily limits and kill switch, $0 model choice with free credits and the $0 fallback model, env vars; roadmap marks step 4 done.
- [ ] **Step 2**: root `npm test`, tsc, lint, build.
- [ ] **Step 3: Commit** `docs: readme step 4`.
