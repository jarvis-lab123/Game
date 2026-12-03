import type { Lang } from '@shared/types';
export interface Session { playerId: string; token: string; name: string; friendCode: string; username?: string | null; }
export interface AnswerView { idx: number; promptId: string; prompt: string; raw: string; canonical: string | null; tier: string; points: number; corrected: boolean; timedOut: boolean; blurb: string; }
export interface Miss { raw: string; left: number }
export type AnswerResponse = GameView & { miss?: Miss };
export interface GameView {
  id: string; mode: string; ref: string; date: string | null; total: number; idx: number; status: 'active' | 'complete'; phase: 'idle' | 'asking' | 'revealed' | 'done';
  score: number; depth: number; serverNow: number; current: { idx: number; promptId: string; prompt: string; startsAt: number | null; deadline: number | null } | null; answers: AnswerView[]; completedAt: number | null; tries?: number; maxTries?: number;
}
declare const __LOCAL__: boolean;
/** true in the offline single-file HTML build (no server, state in localStorage). */
export const IS_LOCAL: boolean = typeof __LOCAL__ !== 'undefined' && __LOCAL__;
const KEY = 'tg.session';
export const getSession = (): Session | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; } };
export const setSession = (s: Session) => localStorage.setItem(KEY, JSON.stringify(s));
export const clearSession = () => localStorage.removeItem(KEY);
let lang: Lang = 'en';
export const setApiLang = (l: Lang) => { lang = l; };

export class ApiError extends Error { constructor(public status: number, public code: string, message: string, public body?: any) { super(message); } }
export async function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (IS_LOCAL) {
    const lb = await import('./local/localBackend');
    try { return (await lb.localApi(path, init, lang)) as T; } catch (e: any) { if (e instanceof lb.LocalError) throw new ApiError(e.status, e.code, e.message, e.body); throw e; }
  }
  const s = getSession();
  const r = await fetch(path + (path.includes('?') ? '&' : '?') + 'lang=' + lang, {
    method: init.method ?? (init.body !== undefined ? 'POST' : 'GET'),
    headers: { 'content-type': 'application/json', ...(s ? { authorization: `Bearer ${s.token}` } : {}) },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(r.status, body?.error ?? 'error', body?.message ?? 'Request failed', body);
  return body as T;
}
export async function ensureSession(): Promise<Session> {
  if (IS_LOCAL) { const s = (await (await import('./local/localBackend')).localSession()) as Session; setSession(s); return s; }
  const s = getSession();
  if (s) { try { await api('/api/player/profile'); return s; } catch (e) { if (!(e instanceof ApiError && e.status === 401)) return s; } }
  const n = await fetch('/api/session/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).then(r => r.json());
  setSession(n); return n;
}
/** Offset between server and client clock, so countdowns derive from the authoritative deadline. */
export const clockOffset = (serverNow: number) => serverNow - Date.now();
