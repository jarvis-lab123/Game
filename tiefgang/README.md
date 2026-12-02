# Tiefgang ▼ the daily dive (DE/EN)

Ein zweisprachiges Pixel-Tauchquiz: **7 Fragen · 25 Sekunden · je seltener deine Antwort, desto tiefer sinkst du.**
A bilingual pixel-art trivia dive: 7 prompts, 25 s each, rarer answers sink deeper. Inspired by the public experience of krillion.io — independent code, art, questions and sounds. **Everything is free: Unlimited, all packs, archive, no ads, no payments.**

## Modes
Daily dive (one attempt per ET day, resumable) · Unlimited (endless, never repeats recently) · Archive (replay any past day) · 7 themed packs with unlockable chapters · Puffer Party (realtime multiplayer hot potato, hidden 10–30 s fuse) · Friends by code · Profile with streaks and dive buddies · Settings (language, sound, music, volume, reduced motion, colorblind palette) · Admin dashboard (`/admin`).

## Run it
```
npm install
npm run build && npm start          # http://localhost:8787
npm run dev                         # hot reload: web :5173, API :8787
npm test                            # 26+ unit/API tests
node tests/e2e/e2e.mjs              # browser E2E (server must be running; Playwright required)
```
Environment: `PORT`, `DB_FILE`, `ADMIN_TOKEN` (set it in production; `/admin` is disabled without it), `GAME_INTRO_MS`.
Free hosting: any Node 22 host (Render/Fly/Railway free tiers, a VPS, a Raspberry Pi). Single process, SQLite file.

## Layout
`shared/` scoring, depth, answer matching · `data/` 100 curated bilingual questions + packs · `server/` Express API, SQLite, Socket.IO party · `web/` React app · `tests/` · `docs/` research (CONFIRMED / INFERRED / ASSUMED / UNKNOWN), architecture, testing.

Honest status: see `docs/testing/known_issues.md` (small demo question set, no Google sign-in, party rooms in memory, no real-device performance numbers).
