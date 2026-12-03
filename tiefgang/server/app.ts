import express, { type NextFunction, type Request, type Response } from 'express';
import { randomBytes, randomUUID } from 'node:crypto';
import { createSession, deviceLabel, playerByToken, registerAuthRoutes, sha } from './auth';
import { all, get, now, run } from './db';
import { allQuestions, dateFromDayNumber, dayNumber, etDate, evaluate, getQuestion, nextResetMs, packChapters, previewCorrection, promptText, questionsForDate, questionsForUnlimited, reloadQuestions } from './engine';
import { PACKS } from '../data/packs';
import { SECONDS_PER_PROMPT, TIER_BY_ID } from '../shared/scoring';
import { depthForScore } from '../shared/depth';
import type { Lang } from '../shared/types';

const INTRO_MS = Number(process.env.GAME_INTRO_MS ?? 3000);           // "descending · the clock starts in 3"
const PROMPT_MS = SECONDS_PER_PROMPT * 1000;
const MAX_TRIES = 5;             // wrong attempts per prompt before it counts as not found
const GRACE_MS = 1500;           // network latency allowance after the deadline

const ADMIN_TOKEN = process.env.ADMIN_TOKEN ?? (process.env.NODE_ENV === 'production' ? '' : 'dev-admin');

declare global { namespace Express { interface Request { player?: { id: string; name: string; friend_code: string }; lang: Lang } } }

// ---------- tiny in-memory rate limiter ----------
const buckets = new Map<string, { n: number; reset: number }>();
const limit = (name: string, max: number, windowMs: number) => (req: Request, res: Response, next: NextFunction) => {
  const key = `${name}:${req.ip}:${req.player?.id ?? ''}`;
  const b = buckets.get(key);
  const t = Date.now();
  if (!b || b.reset < t) { buckets.set(key, { n: 1, reset: t + windowMs }); return next(); }
  if (++b.n > max) return res.status(429).json({ error: 'rate_limited', message: 'Too many requests' });
  next();
};
setInterval(() => { const t = Date.now(); for (const [k, v] of buckets) if (v.reset < t) buckets.delete(k); }, 60_000).unref();

const fail = (res: Response, status: number, error: string, message?: string) => res.status(status).json({ error, message: message ?? error });
const friendCode = () => randomBytes(4).toString('hex').slice(0, 6).toUpperCase();

function newPlayer(name?: string, ua?: string) {
  const id = randomUUID(), token = randomBytes(24).toString('hex');
  let code = friendCode();
  while (get('SELECT 1 FROM players WHERE friend_code = ?', code)) code = friendCode();
  const nm = (name ?? '').trim().slice(0, 20) || 'Diver-' + id.slice(0, 4);
  run('INSERT INTO players (id, token_hash, name, friend_code, created_at) VALUES (?,?,?,?,?)', id, sha(token), nm, code, now());
  run('INSERT INTO sessions (id, player_id, token_hash, device, created_at, last_used_at) VALUES (?,?,?,?,?,?)', randomUUID(), id, sha(token), deviceLabel(ua), now(), now());
  return { playerId: id, token, name: nm, friendCode: code };
}

// ---------- game helpers ----------
type GameRow = Record<string, any>;
function settle(g: GameRow): GameRow {
  // lazily record a timeout when a question was armed and its deadline (+grace) passed with no answer
  if (g.status === 'active' && g.q_deadline && now() > g.q_deadline + GRACE_MS && !get('SELECT 1 FROM game_answers WHERE game_id = ? AND idx = ?', g.id, g.idx)) {
    recordAnswer(g, '', true);
    return get('SELECT * FROM games WHERE id = ?', g.id)!;
  }
  return g;
}
function recordAnswer(g: GameRow, raw: string, timedOut: boolean) {
  const ids: string[] = JSON.parse(g.question_ids);
  const qid = ids[g.idx];
  const ev = timedOut ? { accepted: false, tier: 'none' as const, points: 0, canonical: null, corrected: false } : evaluate(qid, raw);
  run('INSERT INTO game_answers (game_id, idx, question_id, raw, canonical, tier, points, corrected, timed_out, answered_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
    g.id, g.idx, qid, raw.slice(0, 256), ev.canonical, ev.tier, ev.points, ev.corrected ? 1 : 0, timedOut ? 1 : 0, now());
  const score = g.score + ev.points;
  const last = g.idx + 1 >= ids.length;
  run('UPDATE games SET score = ?, status = ?, completed_at = ? WHERE id = ?', score, last ? 'complete' : 'active', last ? now() : null, g.id);
  if (last && g.mode === 'pack') {
    const [packId, ch] = g.ref.split(':');
    const prev = get('SELECT best_score FROM pack_progress WHERE player_id = ? AND pack_id = ? AND chapter = ?', g.player_id, packId, Number(ch));
    if (!prev) run('INSERT INTO pack_progress VALUES (?,?,?,?,?)', g.player_id, packId, Number(ch), score, now());
    else if (score > prev.best_score) run('UPDATE pack_progress SET best_score = ?, completed_at = ? WHERE player_id = ? AND pack_id = ? AND chapter = ?', score, now(), g.player_id, packId, Number(ch));
  }
  return { ...ev, score, last };
}

function gameView(g: GameRow, lang: Lang) {
  g = settle(g);
  const ids: string[] = JSON.parse(g.question_ids);
  const answers = all('SELECT * FROM game_answers WHERE game_id = ? ORDER BY idx', g.id).map(a => {
    const q = getQuestion(a.question_id)?.def;
    return { idx: a.idx, promptId: a.question_id, prompt: q ? promptText(q, lang) : '', raw: a.raw, canonical: a.canonical, tier: a.tier, points: a.points,
      corrected: !!a.corrected, timedOut: !!a.timed_out, blurb: lang === 'de' ? TIER_BY_ID[a.tier as keyof typeof TIER_BY_ID].blurbDe : TIER_BY_ID[a.tier as keyof typeof TIER_BY_ID].blurbEn };
  });
  const answeredCurrent = answers.some(a => a.idx === g.idx);
  const q = getQuestion(ids[g.idx])?.def;
  const armed = !!g.q_starts_at;
  const phase = g.status === 'complete' ? 'done' : answeredCurrent ? 'revealed' : armed ? 'asking' : 'idle';
  return {
    id: g.id, mode: g.mode, ref: g.ref, date: g.game_date, total: ids.length, idx: g.idx, status: g.status, phase,
    score: g.score, depth: depthForScore(g.score), serverNow: now(),
    current: q && (armed || answeredCurrent) ? { idx: g.idx, promptId: q.id, prompt: promptText(q, lang), startsAt: g.q_starts_at, deadline: g.q_deadline } : null,
    answers, completedAt: g.completed_at, tries: g.tries ?? 0, maxTries: MAX_TRIES,
  };
}
function ownGame(req: Request, res: Response): GameRow | null {
  const g = get('SELECT * FROM games WHERE id = ? AND player_id = ?', req.params.id, req.player!.id);
  if (!g) { fail(res, 404, 'not_found', 'Game not found'); return null; }
  return g;
}
function armCurrent(g: GameRow) {
  const t = now();
  run('UPDATE games SET q_starts_at = ?, q_deadline = ? WHERE id = ?', t + INTRO_MS, t + INTRO_MS + PROMPT_MS, g.id);
}
function createGame(playerId: string, mode: string, ref: string, date: string | null, ids: string[]) {
  const id = randomUUID();
  run('INSERT INTO games (id, player_id, mode, ref, game_date, question_ids, created_at) VALUES (?,?,?,?,?,?,?)', id, playerId, mode, ref, date, JSON.stringify(ids), now());
  const g = get('SELECT * FROM games WHERE id = ?', id)!;
  armCurrent(g);
  return get('SELECT * FROM games WHERE id = ?', id)!;
}

// ---------- statistics ----------
export function statsFor(playerId: string) {
  const games = all(`SELECT mode, ref, game_date, score, completed_at FROM games WHERE player_id = ? AND status = 'complete'`, playerId);
  const byMode = (m: string) => games.filter(g => g.mode === m);
  const daily = byMode('daily');
  const dates = [...new Set(daily.map(g => g.game_date as string))].sort();
  let best = 0, run_ = 0, prev = '';
  for (const d of dates) { run_ = prev && Math.round((Date.parse(d) - Date.parse(prev)) / 86400000) === 1 ? run_ + 1 : 1; best = Math.max(best, run_); prev = d; }
  const today = etDate(), yesterday = etDate(Date.now() - 86400000);
  const current = dates.length && (dates[dates.length - 1] === today || dates[dates.length - 1] === yesterday) ? run_ : 0;
  const total = games.reduce((s, g) => s + g.score, 0);
  const packsDone = get(`SELECT COUNT(*) AS n FROM pack_progress WHERE player_id = ?`, playerId)?.n ?? 0;
  return {
    totalDives: games.length, bestScore: games.reduce((m, g) => Math.max(m, g.score), 0),
    averageScore: games.length ? Math.round((total / games.length) * 10) / 10 : 0, totalDepth: depthForScore(total),
    currentStreak: current, bestStreak: best, dailyDives: daily.length, bestDaily: daily.reduce((m, g) => Math.max(m, g.score), 0),
    archiveReplays: byMode('archive').length, unlimitedDives: byMode('unlimited').length, packChaptersDone: packsDone,
    recent: all(`SELECT id, mode, ref, game_date AS date, score, completed_at AS completedAt FROM games WHERE player_id = ? AND status = 'complete' ORDER BY completed_at DESC LIMIT 12`, playerId),
  };
}
export const BUDDIES = [5, 14, 30, 45, 60, 75, 100, 150].map((days, i) => ({
  days, id: ['plankton-pal', 'sea-squirt', 'lantern-fish', 'coral-knight', 'glass-squid', 'fossil-krill', 'mantis-shrimp', 'leviathan'][i],
  en: ['Plankton Pal', 'Sea Squirt', 'Lantern Fish', 'Coral Knight', 'Glass Squid', 'Fossil Krill', 'Mantis Shrimp', 'Leviathan'][i],
  de: ['Plankton-Kumpel', 'Seescheide', 'Laternenfisch', 'Korallenritter', 'Glaskrake', 'Fossiler Krill', 'Fangschreckenkrebs', 'Leviathan'][i],
}));

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '32kb' }));
  app.use((req, _res, next) => { req.lang = req.query.lang === 'de' || req.header('x-lang') === 'de' ? 'de' : 'en'; next(); });

  const auth = (req: Request, res: Response, next: NextFunction) => {
    const h = req.header('authorization') ?? '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : '';
    const p = playerByToken(token);
    if (!p) return fail(res, 401, 'unauthorized', 'Invalid or missing session');
    req.player = p as any; next();
  };
  const admin = (req: Request, res: Response, next: NextFunction) => {
    if (!ADMIN_TOKEN || req.header('x-admin-token') !== ADMIN_TOKEN) return fail(res, 403, 'forbidden', 'Admin only');
    next();
  };

  registerAuthRoutes(app, { auth, limit, fail });
  app.get('/api/health', (_q, r) => r.json({ ok: true, questions: allQuestions().length }));

  // --- sessions ---
  app.post('/api/session/guest', limit('guest', 20, 60_000), (req, res) => res.json(newPlayer(req.body?.name, req.header('user-agent'))));
  app.post('/api/session/transfer-code', auth, (req, res) => {
    const code = randomBytes(5).toString('hex').toUpperCase();
    run('DELETE FROM transfer_codes WHERE player_id = ?', req.player!.id);
    run('INSERT INTO transfer_codes VALUES (?,?,?)', code, req.player!.id, now() + 10 * 60_000);
    res.json({ code, expiresAt: now() + 10 * 60_000 });
  });
  app.post('/api/session/restore', limit('restore', 10, 60_000), (req, res) => {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const t = get('SELECT * FROM transfer_codes WHERE code = ? AND expires_at > ?', code, now());
    if (!t) return fail(res, 404, 'invalid_code', 'Code invalid or expired');
    const token = createSession(t.player_id, 'transfer');   // other devices stay signed in
    run('DELETE FROM transfer_codes WHERE code = ?', code);
    const p = get('SELECT * FROM players WHERE id = ?', t.player_id)!;
    res.json({ playerId: p.id, token, name: p.name, friendCode: p.friend_code });
  });

  // --- player ---
  app.get('/api/player/profile', auth, (req, res) => {
    const stats = statsFor(req.player!.id);
    const acct = get('SELECT username FROM players WHERE id = ?', req.player!.id);
    res.json({ id: req.player!.id, name: req.player!.name, friendCode: req.player!.friend_code, username: acct?.username ?? null, buddies: BUDDIES.map(b => ({ ...b, earned: stats.bestStreak >= b.days })) });
  });
  app.put('/api/player/profile', auth, (req, res) => {
    const name = String(req.body?.name ?? '').trim().slice(0, 20);
    if (name.length < 2) return fail(res, 400, 'invalid_name', 'Name must be 2–20 characters');
    run('UPDATE players SET name = ? WHERE id = ?', name, req.player!.id);
    res.json({ name });
  });
  app.get('/api/player/statistics', auth, (req, res) => res.json(statsFor(req.player!.id)));
  app.get('/api/settings', auth, (req, res) => res.json(JSON.parse(get('SELECT settings FROM players WHERE id = ?', req.player!.id)!.settings)));
  app.put('/api/settings', auth, (req, res) => {
    const b = req.body ?? {}; const s: Record<string, unknown> = {};
    for (const k of ['sound', 'music', 'reducedMotion', 'colorblind']) if (typeof b[k] === 'boolean') s[k] = b[k];
    if (b.lang === 'de' || b.lang === 'en') s.lang = b.lang;
    if (typeof b.volume === 'number') s.volume = Math.max(0, Math.min(1, b.volume));
    run('UPDATE players SET settings = ? WHERE id = ?', JSON.stringify(s), req.player!.id);
    res.json(s);
  });

  // --- daily ---
  const dailyStatus = (playerId: string, date: string) => {
    const g = get(`SELECT id, status, score FROM games WHERE player_id = ? AND mode = 'daily' AND game_date = ?`, playerId, date);
    return g ? { gameId: g.id, status: g.status, score: g.score } : null;
  };
  app.get('/api/daily/current', auth, (req, res) => {
    const date = etDate();
    res.json({ date, dayNumber: dayNumber(date), resetsAt: nextResetMs(), serverNow: now(), prompts: 7, secondsPerPrompt: SECONDS_PER_PROMPT, played: dailyStatus(req.player!.id, date) });
  });
  app.post('/api/daily/start', auth, limit('start', 30, 60_000), (req, res) => {
    const date = etDate();
    const existing = get(`SELECT * FROM games WHERE player_id = ? AND mode = 'daily' AND game_date = ?`, req.player!.id, date);
    if (existing) return res.json(gameView(existing, req.lang)); // one attempt per day; resume instead
    const g = createGame(req.player!.id, 'daily', date, date, questionsForDate(date));
    res.json(gameView(g, req.lang));
  });

  // --- archive ---
  app.get('/api/archive', auth, (req, res) => {
    const today = dayNumber(etDate());
    const page = Math.max(0, Number(req.query.page ?? 0) | 0), size = 20;
    const items = [];
    for (let n = today - 1 - page * size; n >= Math.max(1, today - (page + 1) * size); n--) {
      const date = dateFromDayNumber(n);
      const mine = get(`SELECT MAX(score) AS best, COUNT(*) AS plays FROM games WHERE player_id = ? AND game_date = ? AND status = 'complete'`, req.player!.id, date);
      items.push({ date, dayNumber: n, best: mine?.plays ? mine.best : null, plays: mine?.plays ?? 0 });
    }
    res.json({ items, hasMore: today - 1 - (page + 1) * size >= 1, page });
  });
  app.post('/api/archive/start', auth, limit('start', 30, 60_000), (req, res) => {
    const date = String(req.body?.date ?? '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date >= etDate() || dayNumber(date) < 1) return fail(res, 400, 'invalid_date', 'Only past days can be replayed');
    const g = createGame(req.player!.id, 'archive', date, date, questionsForDate(date));
    res.json(gameView(g, req.lang));
  });

  // --- unlimited (free for everyone) ---
  app.get('/api/unlimited/stats', auth, (req, res) => {
    const r = get(`SELECT COUNT(*) AS n, COALESCE(MAX(score),0) AS best, COALESCE(SUM(score),0) AS total FROM games WHERE player_id = ? AND mode = 'unlimited' AND status = 'complete'`, req.player!.id)!;
    res.json({ completed: r.n, best: r.best, total: r.total, nextNumber: r.n + 1 });
  });
  app.post('/api/unlimited/start', auth, limit('start', 60, 60_000), (req, res) => {
    const n = get(`SELECT COUNT(*) AS n FROM games WHERE player_id = ? AND mode = 'unlimited'`, req.player!.id)!.n + 1;
    res.json(gameView(createGame(req.player!.id, 'unlimited', String(n), null, questionsForUnlimited(req.player!.id)), req.lang));
  });

  // --- packs ---
  app.get('/api/packs', auth, (req, res) => {
    res.json(PACKS.map(p => {
      const chapters = packChapters(p.id)!;
      const prog = new Map(all('SELECT chapter, best_score FROM pack_progress WHERE player_id = ? AND pack_id = ?', req.player!.id, p.id).map(r => [r.chapter as number, r.best_score as number]));
      return { id: p.id, title: req.lang === 'de' ? p.de : p.en, tagline: req.lang === 'de' ? p.tagDe : p.tagEn, accent: p.accent, categories: p.categories,
        chapters: chapters.map((ids, i) => ({ chapter: i, prompts: ids.length, best: prog.get(i) ?? null, unlocked: i === 0 || prog.has(i - 1) })), completed: prog.size };
    }));
  });
  app.post('/api/packs/:id/chapters/:n/start', auth, limit('start', 60, 60_000), (req, res) => {
    const chapters = packChapters(req.params.id);
    const n = Number(req.params.n);
    if (!chapters || !Number.isInteger(n) || n < 0 || n >= chapters.length) return fail(res, 404, 'not_found', 'Chapter not found');
    if (n > 0 && !get('SELECT 1 FROM pack_progress WHERE player_id = ? AND pack_id = ? AND chapter = ?', req.player!.id, req.params.id, n - 1)) return fail(res, 403, 'locked', 'Finish the previous chapter first');
    const ids = [...chapters[n]].sort(() => Math.random() - 0.5);
    res.json(gameView(createGame(req.player!.id, 'pack', `${req.params.id}:${n}`, null, ids), req.lang));
  });

  // --- game ---
  app.get('/api/game/active', auth, (req, res) => {
    const g = get(`SELECT * FROM games WHERE player_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1`, req.player!.id);
    res.json(g ? gameView(g, req.lang) : null);
  });
  app.get('/api/game/:id', auth, (req, res) => { const g = ownGame(req, res); if (g) res.json(gameView(g, req.lang)); });
  app.post('/api/game/:id/arm', auth, (req, res) => {
    let g = ownGame(req, res); if (!g) return;
    g = settle(g);
    if (g.status === 'active' && !g.q_starts_at && !get('SELECT 1 FROM game_answers WHERE game_id = ? AND idx = ?', g.id, g.idx)) { armCurrent(g); g = get('SELECT * FROM games WHERE id = ?', g.id)!; }
    res.json(gameView(g, req.lang));
  });
  app.post('/api/game/:id/preview', auth, limit('preview', 120, 60_000), (req, res) => {
    const g = ownGame(req, res); if (!g) return;
    const ids: string[] = JSON.parse(g.question_ids);
    res.json(previewCorrection(ids[g.idx], String(req.body?.answer ?? '')));
  });
  app.post('/api/game/:id/answer', auth, limit('answer', 120, 60_000), (req, res) => {
    let g = ownGame(req, res); if (!g) return;
    const raw = String(req.body?.answer ?? '');
    if (raw.length > 256) return fail(res, 400, 'too_long', 'Answer too long');
    g = settle(g);
    if (g.status !== 'active') return res.status(409).json({ error: 'not_active', game: gameView(g, req.lang) });
    if (!g.q_starts_at) return fail(res, 409, 'not_armed', 'Question not started');
    if (get('SELECT 1 FROM game_answers WHERE game_id = ? AND idx = ?', g.id, g.idx)) return res.status(409).json({ error: 'duplicate', game: gameView(g, req.lang) });
    const t = now();
    if (t < g.q_starts_at - 400) return fail(res, 425, 'too_early', 'The clock has not started');
    const timedOut = t > g.q_deadline + GRACE_MS;
    if (!timedOut) {
      // not found = WRONG, but the same prompt can be tried again while time is left (max MAX_TRIES wrong tries)
      const qid = (JSON.parse(g.question_ids) as string[])[g.idx];
      if (evaluate(qid, raw).tier === 'none' && t < g.q_deadline && g.tries + 1 < MAX_TRIES) {
        run('UPDATE games SET tries = tries + 1 WHERE id = ?', g.id);
        return res.json({ ...gameView(get('SELECT * FROM games WHERE id = ?', g.id)!, req.lang), miss: { raw: raw.slice(0, 256), left: MAX_TRIES - (g.tries + 1) } });
      }
    }
    recordAnswer(g, raw, timedOut);
    res.json(gameView(get('SELECT * FROM games WHERE id = ?', g.id)!, req.lang));
  });
  app.post('/api/game/:id/next', auth, (req, res) => {
    let g = ownGame(req, res); if (!g) return;
    g = settle(g);
    if (!get('SELECT 1 FROM game_answers WHERE game_id = ? AND idx = ?', g.id, g.idx)) return fail(res, 409, 'unanswered', 'Answer the current prompt first');
    if (g.status === 'active') { run('UPDATE games SET idx = idx + 1, tries = 0, q_starts_at = NULL, q_deadline = NULL WHERE id = ?', g.id); armCurrent({ ...g, idx: g.idx + 1 }); }
    res.json(gameView(get('SELECT * FROM games WHERE id = ?', g.id)!, req.lang));
  });

  // --- friends (code based; comparisons only revealed after you finished today's dive) ---
  app.get('/api/friends', auth, (req, res) => {
    const date = etDate();
    const mine = get(`SELECT score FROM games WHERE player_id = ? AND mode = 'daily' AND game_date = ? AND status = 'complete'`, req.player!.id, date);
    const rows = all(`SELECT p.id, p.name, (SELECT score FROM games g WHERE g.player_id = p.id AND g.mode = 'daily' AND g.game_date = ? AND g.status = 'complete') AS today
      FROM friends f JOIN players p ON p.id = f.friend_id WHERE f.player_id = ?`, date, req.player!.id);
    const list = rows.map(r => ({ id: r.id, name: r.name, today: mine ? r.today ?? null : null, hidden: !mine }));
    const board = mine ? [{ id: req.player!.id, name: req.player!.name, today: mine.score, me: true }, ...list.filter(l => l.today !== null).map(l => ({ ...l, me: false }))].sort((a, b) => (b.today as number) - (a.today as number)) : [];
    res.json({ friendCode: req.player!.friend_code, friends: list, board, finishedToday: !!mine });
  });
  app.post('/api/friends/add', auth, limit('friend', 20, 60_000), (req, res) => {
    const code = String(req.body?.code ?? '').trim().toUpperCase();
    const f = get('SELECT id, name FROM players WHERE friend_code = ?', code);
    if (!f || f.id === req.player!.id) return fail(res, 404, 'not_found', 'No diver with that code');
    if (get('SELECT 1 FROM blocks WHERE player_id = ? AND blocked_id = ?', f.id, req.player!.id)) return fail(res, 404, 'not_found', 'No diver with that code');
    run('INSERT OR IGNORE INTO friends VALUES (?,?,?)', req.player!.id, f.id, now());
    run('INSERT OR IGNORE INTO friends VALUES (?,?,?)', f.id, req.player!.id, now());
    res.json({ id: f.id, name: f.name });
  });
  app.delete('/api/friends/:id', auth, (req, res) => {
    run('DELETE FROM friends WHERE (player_id = ? AND friend_id = ?) OR (player_id = ? AND friend_id = ?)', req.player!.id, req.params.id, req.params.id, req.player!.id);
    res.json({ ok: true });
  });
  app.post('/api/friends/:id/block', auth, (req, res) => {
    run('DELETE FROM friends WHERE (player_id = ? AND friend_id = ?) OR (player_id = ? AND friend_id = ?)', req.player!.id, req.params.id, req.params.id, req.player!.id);
    run('INSERT OR IGNORE INTO blocks VALUES (?,?)', req.player!.id, req.params.id);
    res.json({ ok: true });
  });

  // --- admin ---
  app.get('/api/admin/questions', admin, (_req, res) => res.json(allQuestions()));
  app.put('/api/admin/questions/:id', admin, (req, res) => {
    const b = req.body ?? {};
    if (!b.id || b.id !== req.params.id || !b.en || !b.de || !b.answers || !b.category) return fail(res, 400, 'invalid', 'id, category, en, de, answers required');
    try { if (b.answers.split('|').length > 6) throw new Error('max 6 tier groups'); } catch (e) { return fail(res, 400, 'invalid', (e as Error).message); }
    run('INSERT INTO question_overrides (id, json, deleted, updated_at) VALUES (?,?,0,?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, deleted = 0, updated_at = excluded.updated_at', b.id, JSON.stringify(b), now());
    reloadQuestions(); res.json({ ok: true });
  });
  app.delete('/api/admin/questions/:id', admin, (req, res) => {
    run('INSERT INTO question_overrides (id, json, deleted, updated_at) VALUES (?,NULL,1,?) ON CONFLICT(id) DO UPDATE SET deleted = 1, updated_at = excluded.updated_at', req.params.id, now());
    reloadQuestions(); res.json({ ok: true });
  });
  app.post('/api/admin/test-answer', admin, (req, res) => {
    if (!getQuestion(req.body?.questionId)) return fail(res, 404, 'not_found', 'Unknown question');
    res.json(evaluate(req.body.questionId, String(req.body.answer ?? '')));
  });
  app.put('/api/admin/daily/:date', admin, (req, res) => {
    const ids: string[] = req.body?.questionIds;
    if (!Array.isArray(ids) || ids.length !== 7 || ids.some(i => !getQuestion(i))) return fail(res, 400, 'invalid', 'Exactly 7 known question ids required');
    run('INSERT INTO daily_overrides VALUES (?,?) ON CONFLICT(game_date) DO UPDATE SET question_ids = excluded.question_ids', req.params.date, JSON.stringify(ids));
    res.json({ ok: true });
  });
  app.get('/api/admin/stats', admin, (_req, res) => res.json({
    players: get('SELECT COUNT(*) AS n FROM players')!.n, games: get(`SELECT COUNT(*) AS n FROM games WHERE status = 'complete'`)!.n,
    byMode: all(`SELECT mode, COUNT(*) AS n, ROUND(AVG(score),1) AS avg FROM games WHERE status = 'complete' GROUP BY mode`),
    tiers: all('SELECT tier, COUNT(*) AS n FROM game_answers GROUP BY tier'),
    unmatched: all(`SELECT question_id, raw, COUNT(*) AS n FROM game_answers WHERE tier = 'none' AND timed_out = 0 AND raw != '' GROUP BY question_id, raw ORDER BY n DESC LIMIT 50`),
  }));

  app.use('/api', (_req, res) => fail(res, 404, 'not_found', 'Unknown endpoint'));
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => { console.error(err); fail(res, 500, 'server_error', 'Something went wrong'); });
  return app;
}
