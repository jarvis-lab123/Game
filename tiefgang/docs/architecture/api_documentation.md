# REST API (JSON, `Authorization: Bearer <token>`, `?lang=en|de`)
Errors: `{ "error": "<code>", "message": "…" }` with 400/401/403/404/409/425/429.

| Method & path | Purpose |
|---|---|
| `POST /api/auth/register {username,password}` | turn the current guest into an account → one-time `recoveryCode` |
| `POST /api/auth/login {username,password,mergeGuest?}` | new session for the account (other devices stay signed in); optional merge of the calling guest |
| `POST /api/auth/logout` · `POST /api/auth/change-password` (signs other devices out) · `POST /api/auth/reset {username,recoveryCode,newPassword}` · `DELETE /api/auth/account {password}` | account lifecycle |
| `GET /api/auth/sessions` · `DELETE /api/auth/sessions/:id` | device list / remote sign-out |
| `POST /api/session/guest` | create guest → `{playerId, token, name, friendCode}` |
| `POST /api/session/transfer-code` · `POST /api/session/restore` | move to another device |
| `GET/PUT /api/player/profile` · `GET /api/player/statistics` | profile + buddies, derived stats |
| `GET/PUT /api/settings` | synced settings |
| `GET /api/daily/current` | `{date, dayNumber, resetsAt, serverNow, played}` |
| `POST /api/daily/start` | start or resume today's dive (one attempt per ET day) |
| `GET /api/archive?page=` · `POST /api/archive/start {date}` | past days / replay (no streak) |
| `GET /api/unlimited/stats` · `POST /api/unlimited/start` | endless dives, free |
| `GET /api/packs` · `POST /api/packs/:id/chapters/:n/start` | packs; chapter n locked until n−1 done (403 `locked`) |
| `GET /api/game/active` · `GET /api/game/:id` | recover a game |
| `POST /api/game/:id/arm` | start the intro + clock for the current prompt (idempotent) |
| `POST /api/game/:id/preview {answer}` | autocorrect preview: only the matched name, rate limited |
| `POST /api/game/:id/answer {answer}` | score server-side; 425 too early, 409 duplicate |
| `POST /api/game/:id/next` | advance after the reveal |
| `GET /api/friends` · `POST /api/friends/add {code}` · `DELETE /api/friends/:id` · `POST /api/friends/:id/block` | social |
| `GET/PUT/DELETE /api/admin/questions[/:id]` · `POST /api/admin/test-answer` · `PUT /api/admin/daily/:date` · `GET /api/admin/stats` | admin (`x-admin-token`) |

Game view: `{id, mode, total, idx, status, phase: idle|asking|revealed|done, score, depth, serverNow, current:{prompt, startsAt, deadline}, answers:[…]}`.
Socket.IO events: client→server `party:rooms|create|join|start|answer|rematch|leave`; server→client `party:state|pass|pop|left`.
Rate limits (in memory, per IP+player): guest 20/min, start 30–60/min, answer 120/min, preview 120/min, friends 20/min.
