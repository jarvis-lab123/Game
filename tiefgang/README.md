# Tiefgang ▼ the daily dive (DE/EN)

Ein zweisprachiges Pixel-Tauchquiz: **7 Fragen · 25 Sekunden · je seltener deine Antwort, desto tiefer sinkst du.**
A bilingual pixel-art trivia dive: 7 prompts, 25 s each, rarer answers sink deeper. Inspired by the public experience of krillion.io — independent code, art, questions and sounds. **Everything is free: Unlimited, all packs, archive, no ads, no payments.**

## Modes
Daily dive (one attempt per ET day, resumable) · Unlimited (endless, never repeats recently) · Archive (replay any past day) · 7 themed packs with unlockable chapters · Puffer Party (realtime multiplayer hot potato, hidden 10–30 s fuse) · Friends by code · Profile with streaks and dive buddies · Settings (language, sound, music, volume, reduced motion, colorblind palette) · Admin dashboard (`/admin`).

## Nur eine HTML-Datei / Single HTML file
`tiefgang.html` (≈540 KB) **läuft ohne Server und ohne Internet**: einfach per Doppelklick im Browser öffnen oder aufs Handy kopieren. Tagestauchgang, Unlimited, Archiv, Pakete, Profil und Statistiken funktionieren; der Fortschritt liegt im localStorage des Browsers (Backup/Import unter *Mein Tiefgang*). Nicht enthalten: Konten, Freunde, Puffer-Party (brauchen den Server). Neu bauen: `npm run build:html`. Test: `node tests/e2e/e2e-offline.mjs`.

## Accounts & app
- **Accounts:** username + password (scrypt), no email. A one-time **recovery code** resets a forgotten password. Multi-device sessions with a device list and remote sign-out, change password, delete account, failed-login lockout. Guests can play immediately and **convert their progress into an account**; logging in on another device can merge that device's guest progress.
- **App:** installable **PWA** (offline shell, icons, install button) and an **Android APK** (`android/build.sh`, WebView wrapper with a configurable server address). Details and free hosting options: `docs/architecture/deployment_and_app.md`.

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

## Docker / hosting
`docker build -t tiefgang . && docker run -p 8787:8787 -v tiefgang-data:/data -e ADMIN_TOKEN=change-me tiefgang`

## Layout
`shared/` scoring, depth, answer matching · `data/` 152 curated bilingual questions (≈11,300 answers) + packs · `server/` Express API, SQLite, Socket.IO party · `web/` React app · `android/` APK wrapper · `tests/` · `docs/` research (CONFIRMED / INFERRED / ASSUMED / UNKNOWN), architecture, testing.

Honest status: see `docs/testing/known_issues.md` (small demo question set, no Google sign-in, party rooms in memory, no real-device performance numbers).
