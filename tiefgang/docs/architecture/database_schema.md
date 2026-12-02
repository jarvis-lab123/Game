# Database schema (SQLite, `server/db.ts`)

| Table | Purpose / key columns |
|---|---|
| `players` | `id` PK, `token_hash` (legacy), `name`, `friend_code` UNIQUE, `settings` JSON, `created_at`, **`username`/`username_lc` (unique, nullable), `pw_hash` (scrypt), `recovery_hash` (sha256)** |
| `sessions` | `id` PK, `player_id` FK, `token_hash` UNIQUE, `device`, `created_at`, `last_used_at` — one row per signed-in device |
| `transfer_codes` | `code` PK, `player_id` FK, `expires_at` (10 min) |
| `games` | `id` PK, `player_id` FK, `mode` (daily/archive/unlimited/pack), `ref`, `game_date` (ET), `question_ids` JSON, `idx`, `q_starts_at`, `q_deadline`, `score`, `status`, `created_at`, `completed_at`. **Unique partial index `(player_id, game_date) WHERE mode='daily'`** = one daily attempt. Index `(player_id, mode, status)` |
| `game_answers` | PK `(game_id, idx)` (prevents duplicate submissions), `question_id`, `raw`, `canonical`, `tier`, `points`, `corrected`, `timed_out`, `answered_at` |
| `pack_progress` | PK `(player_id, pack_id, chapter)`, `best_score`, `completed_at` |
| `friends` | PK `(player_id, friend_id)` (stored in both directions) |
| `blocks` | PK `(player_id, blocked_id)` |
| `question_overrides` | admin edits/deletes of curated questions (`json`, `deleted`) |
| `daily_overrides` | pinned 7-question set for a date |

Streaks, statistics and dive buddies are **derived** from `games`, never stored. Foreign keys are enforced (`PRAGMA foreign_keys=ON`); deleting a player cascades. Retention: no automatic deletion; `transfer_codes` rows are consumed/overwritten.
Differences from the brief's table list (ASSUMED): no separate `RarityTiers/AnswerAliases/Questions` tables — answer sets are data files with an override table; no `MultiplayerRooms` table — rooms are ephemeral and in memory (documented limitation: a server restart ends running parties).
