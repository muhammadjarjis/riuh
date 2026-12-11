# Riuh Step 3: Guess-the-Number, Pin-on-a-Map, Order-the-Items Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the three other question types from the spec (guess the number, pin on a map, order the items) end to end: shared scoring, server game loop, bots, player inputs, animated host reveals, the editor, saved results, and a demo quiz that shows all four types.

**Architecture:** `packages/shared` grows a discriminated union of question types, a matching `AnswerValue` union, one scoring function per type, and a per-type reveal shape. The server's `Room` stops assuming multiple choice: answer validation, scoring, bots and the reveal are dispatched per type through small functions in `apps/server/src/question-types.ts`. Order questions are shuffled per room so the public question never leaks the answer. The web app gets one component per type for the player input, the host reveal, the editor fields and the results view. Maps use MapLibre GL JS with OpenFreeMap tiles (free, no key, no account).

**Tech Stack:** existing stack + `maplibre-gl` (web only). No other new runtime dependencies; animations are CSS transitions.

**Spec:** `docs/superpowers/specs/2026-12-11-riuh-live-quiz-design.md` (sections "Question types and scoring", "Reveal", build order step 3). Steps 1–2 plans are in `docs/superpowers/plans/` for context.

## Global Constraints

- All types give 0–1000 points per question, computed only on the server with functions from `packages/shared`. Speed bonus applies only to multiple choice; ties still break on total answer time.
- Question shapes (exact field names), all with `prompt` (1–200 chars) and `timeLimitMs` (one of `TIME_LIMITS_MS`):
  - `{ type: 'multiple_choice', options: string[2..4] (1–80 chars), correctIndex }` (unchanged)
  - `{ type: 'number', answer: number, min: number, max: number, unit?: string (≤12 chars) }` with `min < max`, `min ≤ answer ≤ max`, all finite.
  - `{ type: 'map', lat: number (−90..90), lng: number (−180..180), fullRadiusKm: number (> 0), maxDistanceKm: number (> fullRadiusKm, ≤ 20000) }`; editor defaults 50 and 2000.
  - `{ type: 'order', items: string[3..6] (1–60 chars, unique after trim) }` where `items` is the correct order.
- Answer values on the wire: `player:answer { questionIndex, answer }` where `answer` is `{ kind: 'choice', index } | { kind: 'number', value } | { kind: 'pin', lat, lng } | { kind: 'order', order: number[] }`. The server rejects a kind that does not match the current question, a number outside `[min, max]`, coordinates out of range, or an order that is not a permutation of the displayed items. The old `choice` field is removed (web and server ship together).
- Scoring (exact):
  - number: `err = |guess − answer| / (answer ≠ 0 ? |answer| : max − min)`; 1000 if `err ≤ 0.01`, 0 if `err ≥ 0.5`, linear between, rounded.
  - map: haversine distance `d` in km (Earth radius 6371); 1000 if `d ≤ fullRadiusKm`, 0 if `d ≥ maxDistanceKm`, linear between, rounded.
  - order: `round(1000 × itemsInCorrectPosition / items.length)`.
- The public question never reveals the answer: number sends `min, max, unit` only; map sends no coordinates; order sends the items in a per-room shuffled order that is never the correct order (when items ≥ 3), and the player's `order` indexes that displayed list.
- Reveal payloads (in the snapshot, `reveal.points` unchanged): multiple choice `{ kind: 'choice', correctIndex, counts }`; number `{ kind: 'number', answer, guesses: number[] }`; map `{ kind: 'pin', lat, lng, fullRadiusKm, maxDistanceKm, pins: { lat, lng }[] }`; order `{ kind: 'order', items: string[] (correct order), correctAtPosition: number[] }`. Guesses and pins are anonymous (no player ids) and include bots.
- Maps: `maplibre-gl` with the OpenFreeMap style `https://tiles.openfreemap.org/styles/liberty`, attribution visible, loaded client-side only. If WebGL or the style fails, the map input falls back to two number inputs (latitude, longitude) so the question stays answerable.
- Player inputs must work with keyboard and screen readers: number = slider plus number input; map = pan the map to put the centre crosshair on the spot, then "Lock in" (arrow keys pan); order = list with "Move up / Move down" buttons (drag optional, never required).
- Reveal animation uses CSS transitions only and respects `prefers-reduced-motion` (no motion, final state shown).
- Saved games: `answers.value` stores the `AnswerValue`; `getGame().perQuestion` returns the same per-type reveal shapes as the live reveal (without bots).
- The guest demo quiz covers all four types. UI language English. Keep the existing visual identity (paper #F6F1E7, ink #111, accent #FF4A1C, `.btn`, patterns not colour alone).

## Review Focus

1. A malformed or wrong-kind answer (number out of range, NaN, order with duplicates or wrong length, pin at lat 200, choice on a map question): dropped, no crash, no score. (Tasks 1, 2)
2. The order question's public payload or its shuffle ever equals the correct order, or a reconnecting player sees a different shuffle than before. (Task 2)
3. Number question with answer 0 (division by zero) and with negative ranges. (Task 1)
4. Map rendering fails (no WebGL in a headless browser or an old phone): the fallback inputs appear and the answer still submits. (Task 4)
5. A saved quiz from step 2 (multiple choice only, old payload) still loads, hosts and shows results. (Task 3)

---

### Task 1: Shared types, validation, scoring

**Files:**
- Modify: `packages/shared/src/quiz.ts`, `packages/shared/src/quiz-input.ts`, `packages/shared/src/protocol.ts`, `packages/shared/src/scoring.ts`, `packages/shared/src/index.ts`
- Test: `packages/shared/test/scoring.test.ts`, `packages/shared/test/quiz-input.test.ts`, `packages/shared/test/protocol.test.ts`

**Interfaces:**
- Produces: `NumberQuestion`, `MapQuestion`, `OrderQuestion`, `Question` (union of four), `PublicQuestion` (union: per type without the answer; order carries shuffled `items`), `AnswerValue`, `answerValueSchema`, `RevealPayload` (union above), `scoreNumber(q, value)`, `scoreMap(q, lat, lng)`, `haversineKm(a, b)`, `scoreOrder(correctCount, total)`; `quizInputSchema` accepts the union with the exact limits in Global Constraints; `clientMessageSchema` `player:answer` uses `answerValueSchema` (finite numbers only, order array length 3–6 of ints).

- [ ] **Step 1: Failing tests**: `scoreNumber` (exact hit 1000; 1 % off 1000; 25.5 % off ≈ 500; 50 % off 0; answer 0 uses the range; negative range works); `haversineKm` Jakarta (−6.2088, 106.8456) to Surabaya (−7.2575, 112.7521) ≈ 663 km ± 5; `scoreMap` inside radius 1000, at max 0, midway ≈ 500; `scoreOrder(2, 4)` = 500; schema accepts the new demo-style questions and rejects `min ≥ max`, answer outside range, duplicate order items, 2 or 7 items, `maxDistanceKm ≤ fullRadiusKm`, lat 91; `parseClientMessage` rejects `{ kind: 'number', value: NaN }` and an answer with the removed `choice` field.
- [ ] **Step 2: Implement**; shared tests pass. Server/web type errors from the union are expected until Tasks 2–6; keep `npm test -w @riuh/shared` green and note the broken typecheck in the report.
- [ ] **Step 3: Commit** `feat(shared): number, map and order question types`.

### Task 2: Server game loop for all types

**Files:**
- Create: `apps/server/src/question-types.ts`, `apps/server/test/question-types.test.ts`
- Modify: `apps/server/src/room.ts`, `apps/server/src/bots.ts`, `apps/server/src/transport.ts`, `apps/server/test/*.ts` (update existing tests to the new answer shape)

**Interfaces:**
- `question-types.ts`: `publicQuestion(q, shuffle)`, `validateAnswer(q, shuffle, answer): AnswerValue | null`, `scoreAnswer(q, shuffle, answer, elapsedMs): number`, `buildReveal(q, shuffle, answers: AnswerValue[]): RevealPayload`, `botAnswer(q, shuffle, random): AnswerValue`, `makeShuffle(q, random): number[] | null` (order only; a permutation that is not the identity).
- `Room.answer(playerId, questionIndex, answer: AnswerValue)`; `you.answered: AnswerValue | null` replaces `answeredChoice` in the snapshot; `GameResult.answers[].value: AnswerValue` (order values stored in the correct-item index space, so results don't need the room shuffle).
- Bots: choice as today; number = answer × (1 + N), N uniform in ±0.3, clamped to range; map = point at a random bearing and a random distance up to 0.6 × maxDistanceKm; order = correct with probability 0.4, else one or two random swaps. Delays unchanged.

- [ ] **Step 1: Failing tests** (fake clock): one full game per new type with 2 players + 2 bots ⇒ reveal shapes and points match the shared scoring; wrong-kind and out-of-range answers ignored; order shuffle is never identity, is stable for the room (same for every snapshot and after a player resumes), and a player who submits the displayed order mapped back gets the right score; `GameResult` answer values for order are in correct-item index space.
- [ ] **Step 2: Implement**; update existing room/transport tests to `answer: { kind: 'choice', index }`; all server tests pass; `npx tsc --noEmit -p apps/server` clean.
- [ ] **Step 3: Commit** `feat(server): play number, map and order questions`.

### Task 3: Demo quiz with all four types; database mapping

**Files:**
- Modify: `packages/shared/src/demo-quiz.ts`, `packages/db/src/quizzes.ts`, `packages/db/src/games.ts`
- Test: `packages/db/test/quizzes.test.ts`, `packages/db/test/games.test.ts`

**Interfaces:**
- Demo quiz "Nusantara Warm-up", 6 questions, 20 s each: 2 multiple choice, 1 number (e.g. number of provinces in Indonesia, range 20–50), 1 map (e.g. Borobudur, −7.6079, 110.2038, full 25 km, max 1000 km), 1 order (e.g. islands west to east: Sumatra, Java, Bali, Lombok), 1 more multiple choice at the end. Facts must be correct as of 2026.
- `questions.payload` per type stores every field except `type`, `prompt`, `timeLimitMs`. `getQuiz` rebuilds each type; a step-2 row with `{ options, correctIndex }` and type `multiple_choice` still loads unchanged. No migration needed.
- `getGame().perQuestion[i]` = the per-type reveal payload built from stored answers (reuse a shared builder; bots never stored).

- [ ] **Step 1: Failing tests**: round-trip a quiz with all four types; a manually inserted step-2 style row loads; saved game with one answer per type ⇒ per-type perQuestion shapes.
- [ ] **Step 2: Implement**; db and server tests pass.
- [ ] **Step 3: Commit** `feat(db): store and load all question types; demo quiz covers them`.

### Task 4: Player inputs

**Files:**
- Create: `apps/web/components/play/answers/ChoiceAnswer.tsx`, `NumberAnswer.tsx`, `MapAnswer.tsx`, `OrderAnswer.tsx`, `apps/web/components/map/MapView.tsx` (client-only wrapper around maplibre-gl with crosshair mode, pins, circles, fallback), `apps/web/lib/order.ts` + test (move up/down helpers)
- Modify: `apps/web/components/play/PlayerScreen.tsx`, `apps/web/lib/play.ts` (+ test: `canAnswer` per type), `apps/web/package.json`

- [ ] **Step 1: Failing tests** for `lib/order.ts` and the updated `canAnswer`.
- [ ] **Step 2: Implement** per Global Constraints (input methods, fallback, "Sending…" / "Answer locked in" semantics from step 1 kept: the answer locks only once the snapshot's `you.answered` is set). Import maplibre CSS once. Verify OpenFreeMap's usage terms in its docs before relying on the public instance and note them in the report.
- [ ] **Step 3: Manual check in the browser pane** (phone-sized viewport) for each type with the demo quiz; also check the map fallback by forcing it (e.g. a query flag in dev only or by simulating style failure).
- [ ] **Step 4: Commit** `feat(web): player inputs for number, map and order`.

### Task 5: Host question views and animated reveals

**Files:**
- Create: `apps/web/components/host/reveal/ChoiceReveal.tsx` (moved from RevealView), `NumberReveal.tsx` (number line from min to max, every guess as a dot dropping in with a short stagger, the true answer marked and labelled), `MapReveal.tsx` (all pins drop in, true location marked, rings at fullRadiusKm and maxDistanceKm), `OrderReveal.tsx` (correct order, each item with "N of M placed this right")
- Modify: `apps/web/components/host/QuestionView.tsx` (per-type question display: number shows range and unit; map shows the prompt and a static world view; order shows the shuffled items), `RevealView.tsx` (dispatch)

- [ ] **Step 1: Implement**; reveals readable without colour and without motion (`prefers-reduced-motion`: final state immediately). Pure layout helpers (e.g. number-line positions, ring polygon from centre + radius) get unit tests in `apps/web/lib/reveal.ts`.
- [ ] **Step 2: Manual check**: play the demo with bots to each reveal on the big-screen viewport; take one screenshot per reveal for the report.
- [ ] **Step 3: Commit** `feat(web): host views and reveals for every question type`.

### Task 6: Editor and results for every type

**Files:**
- Modify: `apps/web/components/editor/QuizEditor.tsx` (type picker per question; switching type keeps the prompt and time limit and resets the rest to that type's defaults), `apps/web/lib/editor.ts` + tests
- Create: `apps/web/components/editor/NumberFields.tsx`, `MapFields.tsx` (MapView: click to set the pin, plus lat/lng inputs; radius inputs), `OrderFields.tsx` (3–6 items in correct order, add/remove/move)
- Modify: `apps/web/components/results/QuestionResult.tsx` (dispatch to per-type results reusing the reveal components in a static, no-animation mode)

- [ ] **Step 1: Failing tests** for the new editor helpers (switch type, add/remove order items within 3–6, defaults).
- [ ] **Step 2: Implement**; field errors from the action map to the per-type fields.
- [ ] **Step 3: Manual check**: create a quiz with one question of each type, host it with bots and one player tab, open its results.
- [ ] **Step 4: Commit** `feat(web): edit and review every question type`.

### Task 7: End-to-end tests and README

**Files:**
- Modify: `e2e/full-game.spec.ts` (demo now has all four types: players answer each type through the real inputs; reconnect still during question 2), `e2e/host-saved-quiz.spec.ts` (saved quiz gains a number and an order question), `README.md`

- [ ] **Step 1: Update the specs**; map answers in e2e use the fallback inputs if WebGL is unavailable in headless Chromium, otherwise "Lock in" at the default centre. Run `npm run e2e` until green, then twice more.
- [ ] **Step 2: Root `npm test`, tsc for web/server/db, lint, build.**
- [ ] **Step 3: README**: question types and their exact scoring formulas, how the order shuffle keeps the answer secret, the map stack (MapLibre + OpenFreeMap, $0, attribution) and the fallback, roadmap (step 3 done).
- [ ] **Step 4: Commit** `test(e2e): all question types; docs: readme step 3`.
