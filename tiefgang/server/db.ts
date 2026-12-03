// SQLite persistence via Node's built-in node:sqlite (zero external services => free to host).
// Schema documented in docs/architecture/database_schema.md.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// loaded through require so bundlers/test runners do not try to resolve the 'node:' builtin
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');
const file = process.env.DB_FILE ?? 'data/tiefgang.db';
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
export const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  friend_code TEXT NOT NULL UNIQUE,
  settings TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  device TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_player ON sessions(player_id);
CREATE TABLE IF NOT EXISTS transfer_codes (
  code TEXT PRIMARY KEY, player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,                 -- daily | archive | unlimited | pack
  ref TEXT NOT NULL,                  -- date | unlimited counter | packId:chapter
  game_date TEXT,                     -- ET date for daily/archive
  question_ids TEXT NOT NULL,         -- JSON array
  idx INTEGER NOT NULL DEFAULT 0,     -- current question index
  q_starts_at INTEGER,                -- server time when the current clock starts
  q_deadline INTEGER,                 -- server time when the current prompt expires
  score INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active', -- active | complete
  created_at INTEGER NOT NULL,
  completed_at INTEGER
);
CREATE INDEX IF NOT EXISTS games_player ON games(player_id, mode, status);
CREATE UNIQUE INDEX IF NOT EXISTS games_daily_once ON games(player_id, game_date) WHERE mode = 'daily';
CREATE TABLE IF NOT EXISTS game_answers (
  game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  idx INTEGER NOT NULL,
  question_id TEXT NOT NULL,
  raw TEXT NOT NULL,
  canonical TEXT,
  tier TEXT NOT NULL,
  points INTEGER NOT NULL,
  corrected INTEGER NOT NULL DEFAULT 0,
  timed_out INTEGER NOT NULL DEFAULT 0,
  answered_at INTEGER NOT NULL,
  PRIMARY KEY (game_id, idx)
);
CREATE TABLE IF NOT EXISTS pack_progress (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  pack_id TEXT NOT NULL, chapter INTEGER NOT NULL, best_score INTEGER NOT NULL, completed_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, pack_id, chapter)
);
CREATE TABLE IF NOT EXISTS friends (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  friend_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (player_id, friend_id)
);
CREATE TABLE IF NOT EXISTS blocks (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  blocked_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  PRIMARY KEY (player_id, blocked_id)
);
CREATE TABLE IF NOT EXISTS question_overrides (
  id TEXT PRIMARY KEY, json TEXT, deleted INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_overrides (
  game_date TEXT PRIMARY KEY, question_ids TEXT NOT NULL
);
`);

// additive migrations for accounts (username + password + recovery code)
try { db.exec('ALTER TABLE games ADD COLUMN tries INTEGER NOT NULL DEFAULT 0'); } catch { /* exists */ }
for (const col of ['username TEXT', 'username_lc TEXT', 'pw_hash TEXT', 'recovery_hash TEXT']) {
  try { db.exec(`ALTER TABLE players ADD COLUMN ${col}`); } catch { /* column already exists */ }
}
db.exec('CREATE UNIQUE INDEX IF NOT EXISTS players_username ON players(username_lc) WHERE username_lc IS NOT NULL');
// legacy single-token players keep working: copy their token into the sessions table once
db.exec(`INSERT OR IGNORE INTO sessions (id, player_id, token_hash, device, created_at, last_used_at)
  SELECT 'legacy-' || id, id, token_hash, 'legacy', created_at, created_at FROM players`);

export const now = () => Date.now();
export type Row = Record<string, any>;
export const get = (sql: string, ...p: any[]): Row | undefined => db.prepare(sql).get(...p) as Row | undefined;
export const all = (sql: string, ...p: any[]): Row[] => db.prepare(sql).all(...p) as Row[];
export const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);
