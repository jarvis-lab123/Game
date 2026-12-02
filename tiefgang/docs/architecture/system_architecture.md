# System architecture

```
Browser (React 18 + Vite, TypeScript)         Node 22 (TypeScript via tsx)
 ├─ pages/ (Home, Play, Lists, Account…)  ──► Express REST  /api/*      ──► node:sqlite  (data/tiefgang.db)
 ├─ components/World (scrolling depth scene)  Socket.IO       /socket.io  (Puffer Party, in-memory rooms)
 ├─ audio.ts (WebAudio synth)                 static dist/ + SPA fallback
 └─ store.tsx (settings, session, router)     shared/ (types, scoring, depth, matching) – imported by both sides
```

## Decisions (and why)
| Decision | Reason |
|---|---|
| **SQLite via Node's built-in `node:sqlite`** instead of PostgreSQL + Prisma | User wants no cost and no infrastructure: one process, one file, deploys on any free host. Schema is plain SQL (`server/db.ts`) and portable to Postgres. *Deviation from the brief's preferred stack.* |
| **No PixiJS/canvas** | The scene is a CSS-transformed tall layer with SVG pixel sprites; ~90 creatures, GPU-friendly, accessible, trivially responsive. |
| Shared engine in `shared/` | Matching, tiers and depth are pure functions tested once and used by server (authority) and client (display constants). |
| Server-authoritative timing | `q_starts_at`/`q_deadline` in the DB; client shows `deadline − (now + serverOffset)`. |
| Guest tokens, hashed | `players.token_hash = sha256(token)`; token lives in localStorage; transfer codes rotate it. |
| Questions in code + DB overrides | Curated data is reviewable in git; admin edits are stored as overrides and hot-reloaded. |
| Hidden fuse | Party deadline stays on the server (matches the reference's "hidden fuse"). |

## Run
```
npm install
npm run build && npm start        # http://localhost:8787  (serves API + built app)
npm run dev                       # Vite on :5173 with proxy to the API on :8787
npm test                          # unit + API integration tests
node tests/e2e/e2e.mjs            # browser E2E (needs a running server and Playwright)
```
Env: `PORT`, `DB_FILE` (default `data/tiefgang.db`, `:memory:` for tests), `ADMIN_TOKEN` (required in production, `dev-admin` otherwise), `GAME_INTRO_MS` (default 3000).
