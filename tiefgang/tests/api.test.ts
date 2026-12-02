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
  it('plays all 7 prompts server-side; score never comes from the client', async () => {
    let view = (await j(`/api/game/${gameId}`, { headers: H(token) })).body;
    for (let i = 0; i < 7; i++) {
      await new Promise(r => setTimeout(r, Math.max(0, view.current.startsAt - Date.now()) + 50));
      const r = await j(`/api/game/${gameId}/answer`, { method: 'POST', headers: H(token), body: JSON.stringify({ answer: 'zzzz-not-an-answer', score: 9999, points: 100 }) });
      expect(r.status).toBe(200); expect(r.body.answers[i].points).toBe(0);
      const dup = await j(`/api/game/${gameId}/answer`, { method: 'POST', headers: H(token), body: JSON.stringify({ answer: 'again' }) });
      expect(dup.status).toBe(409);
      view = (await j(`/api/game/${gameId}/next`, { method: 'POST', headers: H(token), body: '{}' })).body;
    }
    expect(view.status).toBe('complete'); expect(view.score).toBe(0); expect(view.answers).toHaveLength(7);
  }, 60_000);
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
