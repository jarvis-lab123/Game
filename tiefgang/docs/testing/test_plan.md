# Test plan & results
Run: `npm test` (Vitest) and `node tests/e2e/e2e.mjs` (Playwright).

| Area | Where | Status |
|---|---|---|
| Tier values 10/15/30/60/85/100, depth ×10, zones | `tests/unit.test.ts` | pass |
| Matching hierarchy: exact, alias, umlaut variant, controlled typo, short-word rule, ambiguity rejection, 5000-char and emoji/HTML input | `tests/unit.test.ts` | pass |
| Puffer fuse 10–30 s, pass keeps time, <8 s → 8 s | `tests/unit.test.ts` | pass |
| Data lint: ≥100 questions, unique ids, EN+DE prompts, ≥8 answers, no stray `(` `)` `?` | `tests/data.test.ts` | pass |
| API: guest session, auth, daily start/resume, 425 too early, 409 duplicate, client score ignored, full 7-prompt dive, statistics, unlimited, pack locking, friends visibility, admin auth, admin test-answer, device transfer | `tests/api.test.ts` | pass |
| Browser E2E (390×844, German): full dive with 6 tiers incl. 0 points, autocorrect preview, results depth, reload state, 9 routes render, 2-browser party create/join/start, **zero console errors** | `tests/e2e/e2e.mjs` | pass |
| Responsive screenshots 375/430/768/1440 | `docs/testing/screens` | captured, reviewed manually (home, packs) |
| Network interruption, long idle, very large rooms | – | **not tested** |
| Load / memory leak / 60 FPS on real phones | – | **not tested** (see known_issues) |
