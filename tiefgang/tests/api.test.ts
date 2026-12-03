import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Server } from 'node:http';

let server: Server, base = '';
const H = (token?: string) => ({ 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) });
const j = async (path: string, init: RequestInit = {}) => { const r = await fetch(base + path, init); return { status: r.status, body: await r.json().catch(() => null) as any }; };

beforeAll(async () => {
  process.env.DB_FILE = ':memory:'; process.env.GAME_INTRO_MS = '900'; process.env.ADMIN_TOKEN = 'test-admin';
  const { createApp } = await import('../server/app');
  server = createApp().listen(0);
  base = `http://127.0.0.1:${(server.address() as any).port}`;
});
afterAll(() => { server.close(); });

describe('API: session + daily dive', () => {
  let token = '', gameId = '';
  it('creates a guest identity', async () => {
    const r = await j('/api/session/guest', { method: 'POST', headers: H(), body: '{}' });
    expect(r.status).toBe(200); token = r.body.token; expect(r.body.friendCode).toHaveLength(6);
  });
  it('rejects unauthenticated access', async () => { expect((await j('/api/player/profile')).status).toBe(401); });
  it('daily/current reports date, day number, reset in the future', async () => {
    const r = await j('/api/daily/current', { headers: H(token) });
    expect(r.body.prompts).toBe(7); expect(r.body.resetsAt).toBeGreaterThan(Date.now()); expect(r.body.dayNumber).toBeGreaterThan(0);
  });
  it('starts the daily dive; second start resumes the same game (one attempt per day)', async () => {
    const a = await j('/api/daily/start', { method: 'POST', headers: H(token), body: '{}' });
    const b = await j('/api/daily/start', { method: 'POST', headers: H(token), body: '{}' });
    gameId = a.body.id; expect(b.body.id).toBe(gameId); expect(a.body.total).toBe(7); expect(a.body.current.prompt.length).toBeGreaterThan(5);
  });
  it('rejects an answer before the clock starts', async () => {
    const r = await j(`/api/game/${gameId}/answer`, { method: 'POST', headers: H(token), body: JSON.stringify({ answer: 'x' }) });
    expect(r.status).toBe(425);
  });
  it('not found = wrong but retryable: 4 free retries, the 5th wrong try counts as not found (0 points)', async () => {
    const view0 = (await j(`/api/game/${gameId}`, { headers: H(token) })).body;
    await new Promise(r => setTimeout(r, Math.max(0, view0.current.startsAt - Date.now()) + 50));
    for (let k = 1; k <= 4; k++) {
      const r = await j(`/api/game/${gameId}/answer`, { method: 'POST', headers: H(token), body: JSON.stringify({ answer: 'zzzz-not-an-answer' }) });
      expect(r.status).toBe(200); expect(r.body.miss).toEqual({ raw: 'zzzz-not-an-answer', left: 5 - k }); expect(r.body.answers).toHaveLength(0); expect(r.body.phase).toBe('asking');
    }
    const last = await j(`/api/game/${gameId}/answer`, { method: 'POST', headers: H(token), body: JSON.stringify({ answer: 'zzzz-not-an-answer' }) });
    expect(last.body.miss).toBeUndefined(); expect(last.body.answers).toHaveLength(1); expect(last.body.answers[0].points).toBe(0); expect(last.body.phase).toBe('revealed');
    expect((await j(`/api/game/${gameId}/answer`, { method: 'POST', headers: H(token), body: JSON.stringify({ answer: 'again' }) })).status).toBe(409);
  });
  it('plays all 7 prompts server-side; score never comes from the client', async () => {
    let view = (await j(`/api/game/${gameId}/next`, { method: 'POST', headers: H(token), body: '{}' })).body;
    for (let i = 1; i < 7; i++) {
      await new Promise(r => setTimeout(r, Math.max(0, view.current.startsAt - Date.now()) + 50));
      let r: any;
      for (let k = 0; k < 5; k++) { r = await j(`/api/game/${gameId}/answer`, { method: 'POST', headers: H(token), body: JSON.stringify({ answer: 'zzzz-not-an-answer', score: 9999, points: 100 }) }); expect(r.status).toBe(200); if (!r.body.miss) break; }
      expect(r.body.answers[i].points).toBe(0);
      const dup = await j(`/api/game/${gameId}/answer`, { method: 'POST', headers: H(token), body: JSON.stringify({ answer: 'again' }) });
      expect(dup.status).toBe(409);
      view = (await j(`/api/game/${gameId}/next`, { method: 'POST', headers: H(token), body: '{}' })).body;
    }
    expect(view.status).toBe('complete'); expect(view.score).toBe(0); expect(view.answers).toHaveLength(7);
  }, 90_000);
  it('statistics are calculated from stored games', async () => {
    const s = (await j('/api/player/statistics', { headers: H(token) })).body;
    expect(s.totalDives).toBe(1); expect(s.dailyDives).toBe(1); expect(s.currentStreak).toBe(1);
  });
});

describe('API: unlimited, packs, friends, admin', () => {
  let token = '';
  beforeAll(async () => { token = (await j('/api/session/guest', { method: 'POST', headers: H(), body: '{}' })).body.token; });
  it('unlimited is free and endless', async () => {
    const a = await j('/api/unlimited/start', { method: 'POST', headers: H(token), body: '{}' });
    expect(a.status).toBe(200); expect(a.body.total).toBe(7);
  });
  it('pack chapter 2 is locked until chapter 1 is finished', async () => {
    const packs = (await j('/api/packs', { headers: H(token) })).body;
    expect(packs.length).toBeGreaterThanOrEqual(4);
    expect((await j('/api/packs/geography/chapters/1/start', { method: 'POST', headers: H(token), body: '{}' })).status).toBe(403);
    expect((await j('/api/packs/geography/chapters/0/start', { method: 'POST', headers: H(token), body: '{}' })).status).toBe(200);
  });
  it('friends: add by code, comparison hidden until you finished today', async () => {
    const other = (await j('/api/session/guest', { method: 'POST', headers: H(), body: '{}' })).body;
    expect((await j('/api/friends/add', { method: 'POST', headers: H(token), body: JSON.stringify({ code: other.friendCode }) })).status).toBe(200);
    const f = (await j('/api/friends', { headers: H(token) })).body;
    expect(f.friends).toHaveLength(1); expect(f.finishedToday).toBe(false); expect(f.board).toEqual([]);
  });
  it('admin endpoints require the admin token', async () => {
    expect((await j('/api/admin/questions')).status).toBe(403);
    const r = await j('/api/admin/questions', { headers: { 'x-admin-token': 'test-admin' } });
    expect(r.body.length).toBeGreaterThanOrEqual(100);
  });
  it('admin can test an answer against the validation engine', async () => {
    const r = await j('/api/admin/test-answer', { method: 'POST', headers: { ...H(), 'x-admin-token': 'test-admin' }, body: JSON.stringify({ questionId: 'geo-13', answer: 'brasilien' }) });
    expect(r.body).toMatchObject({ accepted: true, tier: 'plankton', points: 10, canonical: 'Brazil' });
  });
  it('device transfer code restores the same player', async () => {
    const g = (await j('/api/session/guest', { method: 'POST', headers: H(), body: '{}' })).body;
    const c = (await j('/api/session/transfer-code', { method: 'POST', headers: H(g.token), body: '{}' })).body;
    const r = (await j('/api/session/restore', { method: 'POST', headers: H(), body: JSON.stringify({ code: c.code }) })).body;
    expect(r.playerId).toBe(g.playerId); expect(r.token).not.toBe(g.token);
  });
});

describe('API: accounts', () => {
  const guest = async () => (await j('/api/session/guest', { method: 'POST', headers: H(), body: '{}' })).body;
  const post = (path: string, token: string | undefined, body: unknown) => j(path, { method: 'POST', headers: H(token), body: JSON.stringify(body) });
  let a: any, recovery = '';
  it('registers a guest as an account and keeps the identity', async () => {
    a = await guest();
    expect((await post('/api/auth/register', a.token, { username: 'ab', password: 'longenough1' })).body.error).toBe('invalid_username');
    expect((await post('/api/auth/register', a.token, { username: 'Mira_1', password: 'short' })).body.error).toBe('weak_password');
    const r = await post('/api/auth/register', a.token, { username: 'Mira_1', password: 'correct horse' });
    expect(r.status).toBe(200); expect(r.body.recoveryCode).toMatch(/^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/); recovery = r.body.recoveryCode;
    expect((await j('/api/player/profile', { headers: H(a.token) })).body.username).toBe('Mira_1');
    expect((await post('/api/auth/register', a.token, { username: 'Other', password: 'correct horse' })).status).toBe(409);
  });
  it('usernames are unique case-insensitively', async () => {
    const g = await guest();
    expect((await post('/api/auth/register', g.token, { username: 'MIRA_1', password: 'correct horse' })).body.error).toBe('username_taken');
  });
  it('logs in on a second device without signing out the first, merging guest progress', async () => {
    const g = await guest();
    await post('/api/unlimited/start', g.token, {});                                    // guest has an (unfinished) game
    const bad = await post('/api/auth/login', g.token, { username: 'mira_1', password: 'wrong password' });
    expect(bad.status).toBe(401);
    const ok = await post('/api/auth/login', g.token, { username: 'mira_1', password: 'correct horse', mergeGuest: true });
    expect(ok.status).toBe(200); expect(ok.body.playerId).toBe(a.playerId); expect(ok.body.username).toBe('Mira_1');
    expect((await j('/api/player/profile', { headers: H(a.token) })).status).toBe(200);        // first device still valid
    expect((await j('/api/player/profile', { headers: H(g.token) })).status).toBe(401);        // guest identity was merged away
    expect((await j('/api/game/active', { headers: H(ok.body.token) })).body).not.toBeNull();  // its game moved to the account
    const sessions = (await j('/api/auth/sessions', { headers: H(ok.body.token) })).body;
    expect(sessions.length).toBeGreaterThanOrEqual(2); expect(sessions.filter((s: any) => s.current)).toHaveLength(1);
  });
  it('locks a username after repeated failures', async () => {
    const g = await guest(); let last = 0;
    for (let i = 0; i < 6; i++) last = (await post('/api/auth/login', g.token, { username: 'mira_1', password: 'nope nope nope' })).status;
    expect(last).toBe(429);
  });
  it('changing the password signs other devices out', async () => {
    const dev2 = (await post('/api/auth/login', undefined, { username: 'mira_1', password: 'correct horse' }));
    // locked above (per username); use a fresh account for this check
    const b = await guest(); await post('/api/auth/register', b.token, { username: 'pw_user', password: 'first password' });
    const other = (await post('/api/auth/login', undefined, { username: 'pw_user', password: 'first password' })).body;
    expect((await post('/api/auth/change-password', b.token, { oldPassword: 'first password', newPassword: 'second password' })).status).toBe(200);
    expect((await j('/api/player/profile', { headers: H(other.token) })).status).toBe(401);
    expect((await j('/api/player/profile', { headers: H(b.token) })).status).toBe(200);
    expect((await post('/api/auth/login', undefined, { username: 'pw_user', password: 'second password' })).status).toBe(200);
    void dev2;
  });
  it('resets a forgotten password with the recovery code (single use, rotates the code)', async () => {
    const g = await guest(); const r = await post('/api/auth/register', g.token, { username: 'forgetful', password: 'old password 1' });
    expect((await post('/api/auth/reset', undefined, { username: 'forgetful', recoveryCode: 'AAAA-AAAA-AAAA-AAAA', newPassword: 'new password 1' })).status).toBe(401);
    const ok = await post('/api/auth/reset', undefined, { username: 'forgetful', recoveryCode: r.body.recoveryCode.toLowerCase(), newPassword: 'new password 1' });
    expect(ok.status).toBe(200); expect(ok.body.recoveryCode).not.toBe(r.body.recoveryCode);
    expect((await post('/api/auth/reset', undefined, { username: 'forgetful', recoveryCode: r.body.recoveryCode, newPassword: 'again again 1' })).status).toBe(401);
    expect((await post('/api/auth/login', undefined, { username: 'forgetful', password: 'new password 1' })).status).toBe(200);
    void recovery;
  });
  it('logout ends the session; deleting the account removes the data', async () => {
    const g = await guest(); await post('/api/auth/register', g.token, { username: 'bye_user', password: 'bye password 1' });
    const s2 = (await post('/api/auth/login', undefined, { username: 'bye_user', password: 'bye password 1' })).body;
    expect((await post('/api/auth/logout', s2.token, {})).status).toBe(200);
    expect((await j('/api/player/profile', { headers: H(s2.token) })).status).toBe(401);
    expect((await j('/api/auth/account', { method: 'DELETE', headers: H(g.token), body: JSON.stringify({ password: 'wrong' }) })).status).toBe(401);
    expect((await j('/api/auth/account', { method: 'DELETE', headers: H(g.token), body: JSON.stringify({ password: 'bye password 1' }) })).status).toBe(200);
    expect((await post('/api/auth/login', undefined, { username: 'bye_user', password: 'bye password 1' })).status).toBe(401);
  });
});
