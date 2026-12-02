# Accounts, profile, friends

## Reference (CONFIRMED)
Guests play immediately with a random browser-generated id kept in localStorage; Google sign-in syncs streaks, scores, completed games and purchases across devices; the app asks before merging this device's history into the account. Streaks use midnight ET; archive replays do not extend streaks. Friends need sign-in; leaderboards compare scores and answers after you finish. Dive buddies unlock at 5/14/30/45/60/75/100/150-day streaks.

## Tiefgang (ASSUMED)
- **Guest first, no registration**: `POST /api/session/guest` returns `{playerId, token}`; only a SHA-256 hash of the token is stored.
- **Google OAuth is not implemented** (needs an external client id; integration point = `server/app.ts` session routes). Replacement that costs nothing: a 10-minute **device transfer code** (`/api/session/transfer-code`, `/api/session/restore`) moves a player to a new device and rotates the token.
- Profile: name (2–20 chars), friend code, statistics computed from stored games (total dives, best, average, total depth, current/best streak, daily dives, best daily, archive/unlimited counts, pack chapters done), 8 dive buddies by best streak. No fabricated numbers.
- Friends: add by code, remove, block; the comparison board is **hidden until you finished today's dive**; friends' answers are never exposed.

## Update: real accounts
Implemented username + password accounts with recovery code, multi-device sessions and guest merge (see `architecture/api_documentation.md`). Google sign-in of the reference remains out of scope (needs an external client id).
