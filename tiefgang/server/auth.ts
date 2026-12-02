// Accounts: username + password (scrypt), recovery code, multi-device sessions, guest merge.
// No email is collected (privacy + zero cost); password reset works with the one-time recovery code.
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import { createHash, randomBytes, randomUUID, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { all, db, get, now, run } from './db';

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
export const sha = (s: string) => createHash('sha256').update(s).digest('hex');

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16); const h = await scrypt(pw, salt, 64);
  return `scrypt$${salt.toString('hex')}$${h.toString('hex')}`;
}
export async function verifyPassword(pw: string, stored: string | null | undefined): Promise<boolean> {
  const [, saltHex, hashHex] = (stored ?? 'scrypt$00$00').split('$');
  const salt = Buffer.from(saltHex ?? '00', 'hex'); const want = Buffer.from(hashHex ?? '00', 'hex');
  const got = await scrypt(pw, salt, want.length || 64); // always do the work, also for unknown users (no timing oracle)
  return !!stored && got.length === want.length && timingSafeEqual(got, want);
}

export function createSession(playerId: string, device = ''): string {
  const token = randomBytes(24).toString('hex'); const t = now();
  run('INSERT INTO sessions (id, player_id, token_hash, device, created_at, last_used_at) VALUES (?,?,?,?,?,?)', randomUUID(), playerId, sha(token), device.slice(0, 80), t, t);
  return token;
}
export function playerByToken(token: string): { id: string; name: string; friend_code: string; sessionId: string } | null {
  if (!token) return null;
  const r = get(`SELECT p.id, p.name, p.friend_code, s.id AS sessionId, s.last_used_at FROM sessions s JOIN players p ON p.id = s.player_id WHERE s.token_hash = ?`, sha(token));
  if (!r) return null;
  if (now() - r.last_used_at > 3600_000) run('UPDATE sessions SET last_used_at = ? WHERE id = ?', now(), r.sessionId);
  return { id: r.id, name: r.name, friend_code: r.friend_code, sessionId: r.sessionId };
}
export const deviceLabel = (ua = ''): string => {
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'App';
  return `${br} · ${os}`;
};
export const recoveryCode = () => (randomBytes(8).toString('hex').toUpperCase().match(/.{4}/g) as string[]).join('-');
export const USERNAME_RE = /^[a-zA-Z0-9_.-]{3,20}$/;
export const passwordProblem = (pw: unknown): string | null => typeof pw !== 'string' || pw.length < 8 ? 'Password must be at least 8 characters' : pw.length > 128 ? 'Password too long' : null;

// failed-login lockout per username (in memory): 5 failures → 5 minutes
const fails = new Map<string, { n: number; until: number }>();
const locked = (u: string) => (fails.get(u)?.until ?? 0) > Date.now();
const fail1 = (u: string) => { const f = fails.get(u) ?? { n: 0, until: 0 }; f.n++; if (f.n >= 5) { f.until = Date.now() + 300_000; f.n = 0; } fails.set(u, f); };

/** Move everything a guest did on this device into the account (daily-day conflicts become archive plays). */
export function mergeGuestInto(guestId: string, accountId: string): void {
  if (guestId === accountId) return;
  db.exec('BEGIN');
  try {
    run(`UPDATE games SET mode = 'archive' WHERE player_id = ? AND mode = 'daily' AND game_date IN (SELECT game_date FROM games WHERE player_id = ? AND mode = 'daily')`, guestId, accountId);
    run('UPDATE games SET player_id = ? WHERE player_id = ?', accountId, guestId);
    for (const r of all('SELECT * FROM pack_progress WHERE player_id = ?', guestId)) {
      run(`INSERT INTO pack_progress VALUES (?,?,?,?,?) ON CONFLICT(player_id, pack_id, chapter) DO UPDATE SET best_score = MAX(best_score, excluded.best_score)`, accountId, r.pack_id, r.chapter, r.best_score, r.completed_at);
    }
    for (const r of all('SELECT friend_id FROM friends WHERE player_id = ?', guestId)) if (r.friend_id !== accountId) {
      run('INSERT OR IGNORE INTO friends VALUES (?,?,?)', accountId, r.friend_id, now()); run('INSERT OR IGNORE INTO friends VALUES (?,?,?)', r.friend_id, accountId, now());
    }
    run('DELETE FROM players WHERE id = ?', guestId);   // cascades remaining rows + sessions
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

interface Deps { auth: RequestHandler; limit: (n: string, max: number, ms: number) => RequestHandler; fail: (res: Response, status: number, code: string, msg?: string) => Response; }
export function registerAuthRoutes(app: Express, { auth, limit, fail }: Deps) {
  const optionalAuth = (req: Request, _res: Response, next: NextFunction) => { const h = req.header('authorization') ?? ''; const p = playerByToken(h.startsWith('Bearer ') ? h.slice(7) : ''); if (p) req.player = p as any; next(); };
  const view = (id: string, token: string) => { const p = get('SELECT id, name, friend_code, username FROM players WHERE id = ?', id)!; return { playerId: p.id, token, name: p.name, friendCode: p.friend_code, username: p.username ?? null }; };

  app.post('/api/auth/register', auth, limit('register', 8, 3600_000), async (req, res) => {
    const { username, password } = req.body ?? {};
    if (get('SELECT username FROM players WHERE id = ?', req.player!.id)?.username) return fail(res, 409, 'already_account', 'This device already has an account');
    if (typeof username !== 'string' || !USERNAME_RE.test(username)) return fail(res, 400, 'invalid_username', 'Username: 3–20 letters, digits, . _ -');
    const pwErr = passwordProblem(password); if (pwErr) return fail(res, 400, 'weak_password', pwErr);
    if (get('SELECT 1 FROM players WHERE username_lc = ?', username.toLowerCase())) return fail(res, 409, 'username_taken', 'Username already taken');
    const code = recoveryCode();
    run('UPDATE players SET username = ?, username_lc = ?, pw_hash = ?, recovery_hash = ?, name = ? WHERE id = ?', username, username.toLowerCase(), await hashPassword(password), sha(code), username, req.player!.id);
    res.json({ recoveryCode: code, account: { username } });
  });

  app.post('/api/auth/login', optionalAuth, limit('login', 15, 60_000), async (req, res) => {
    const { username, password, mergeGuest } = req.body ?? {};
    if (typeof username !== 'string' || typeof password !== 'string') return fail(res, 400, 'invalid', 'Username and password required');
    const key = username.toLowerCase();
    if (locked(key)) return fail(res, 429, 'locked', 'Too many failed attempts. Try again in a few minutes.');
    const acct = get('SELECT id, pw_hash FROM players WHERE username_lc = ?', key);
    const ok = await verifyPassword(password, acct?.pw_hash);
    if (!acct || !ok) { fail1(key); return fail(res, 401, 'bad_credentials', 'Wrong username or password'); }
    fails.delete(key);
    const guest = req.player && req.player.id !== acct.id ? req.player.id : null;
    if (guest && mergeGuest && !get('SELECT username FROM players WHERE id = ?', guest)?.username) mergeGuestInto(guest, acct.id);
    res.json(view(acct.id, createSession(acct.id, deviceLabel(req.header('user-agent')))));
  });

  app.post('/api/auth/logout', auth, (req, res) => { run('DELETE FROM sessions WHERE id = ?', (req.player as any).sessionId); res.json({ ok: true }); });

  app.post('/api/auth/change-password', auth, limit('pw', 10, 3600_000), async (req, res) => {
    const { oldPassword, newPassword } = req.body ?? {};
    const acct = get('SELECT pw_hash, username FROM players WHERE id = ?', req.player!.id);
    if (!acct?.username) return fail(res, 400, 'no_account', 'Create an account first');
    if (!(await verifyPassword(String(oldPassword ?? ''), acct.pw_hash))) return fail(res, 401, 'bad_credentials', 'Current password is wrong');
    const pwErr = passwordProblem(newPassword); if (pwErr) return fail(res, 400, 'weak_password', pwErr);
    run('UPDATE players SET pw_hash = ? WHERE id = ?', await hashPassword(newPassword), req.player!.id);
    run('DELETE FROM sessions WHERE player_id = ? AND id != ?', req.player!.id, (req.player as any).sessionId); // sign out other devices
    res.json({ ok: true });
  });

  app.post('/api/auth/reset', limit('reset', 6, 3600_000), async (req, res) => {
    const { username, recoveryCode: rc, newPassword } = req.body ?? {};
    const key = String(username ?? '').toLowerCase();
    if (locked('reset:' + key)) return fail(res, 429, 'locked', 'Too many attempts. Try again later.');
    const acct = key ? get('SELECT id, recovery_hash FROM players WHERE username_lc = ?', key) : undefined;
    const given = sha(String(rc ?? '').toUpperCase().replace(/\s/g, ''));
    const okRec = !!acct?.recovery_hash && given.length === acct.recovery_hash.length && timingSafeEqual(Buffer.from(given), Buffer.from(acct.recovery_hash));
    if (!okRec) { fail1('reset:' + key); return fail(res, 401, 'bad_recovery', 'Username or recovery code is wrong'); }
    const pwErr = passwordProblem(newPassword); if (pwErr) return fail(res, 400, 'weak_password', pwErr);
    const code = recoveryCode();
    run('UPDATE players SET pw_hash = ?, recovery_hash = ? WHERE id = ?', await hashPassword(newPassword), sha(code), acct!.id);
    run('DELETE FROM sessions WHERE player_id = ?', acct!.id);
    res.json({ recoveryCode: code, ...view(acct!.id, createSession(acct!.id, deviceLabel(req.header('user-agent')))) });
  });

  app.get('/api/auth/sessions', auth, (req, res) => res.json(all('SELECT id, device, created_at AS createdAt, last_used_at AS lastUsedAt FROM sessions WHERE player_id = ? ORDER BY last_used_at DESC', req.player!.id).map(s => ({ ...s, current: s.id === (req.player as any).sessionId }))));
  app.delete('/api/auth/sessions/:id', auth, (req, res) => { run('DELETE FROM sessions WHERE id = ? AND player_id = ?', req.params.id, req.player!.id); res.json({ ok: true }); });

  app.delete('/api/auth/account', auth, limit('delete', 5, 3600_000), async (req, res) => {
    const acct = get('SELECT pw_hash, username FROM players WHERE id = ?', req.player!.id);
    if (acct?.username && !(await verifyPassword(String(req.body?.password ?? ''), acct.pw_hash))) return fail(res, 401, 'bad_credentials', 'Password is wrong');
    run('DELETE FROM players WHERE id = ?', req.player!.id);
    res.json({ ok: true });
  });
}
