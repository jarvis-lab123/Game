// Offline backend for the single-file HTML build: the same API contract as server/app.ts,
// but every rule runs in the browser and state lives in localStorage. Trust model: personal, single device.
import { QUESTIONS } from '../../../data';
import { PACKS } from '../../../data/packs';
import { buildIndex, matchAnswer, normalize, parseAnswerSet, suggestAnswers, type Index } from '@shared/match';
import { PROMPTS_PER_DIVE, SECONDS_PER_PROMPT, TIER_BY_ID, type TierId } from '@shared/scoring';
import { depthForScore } from '@shared/depth';
import { dateFromDayNumber, dayNumber, etDate, nextResetMs, selectDaily, splitChapters } from '@shared/daily';
import type { Lang } from '@shared/types';

const KEY = 'tg.local.v1';
// tests may shorten the 3 s intro via localStorage 'tg.intro' (ms)
const MAX_TRIES = 5; // wrong attempts per prompt before it counts as not found
const INTRO_MS = Number(typeof localStorage !== 'undefined' ? localStorage.getItem('tg.intro') ?? 3000 : 3000), PROMPT_MS = SECONDS_PER_PROMPT * 1000, GRACE_MS = 1500;
class LocalError extends Error { constructor(public status: number, public code: string, message: string, public body?: any) { super(message); } }

interface Ans { idx: number; qid: string; raw: string; canonical: string | null; tier: TierId; points: number; corrected: boolean; timedOut: boolean; at: number; }
interface Game { tries: number; id: string; mode: string; ref: string; date: string | null; qids: string[]; idx: number; startsAt: number | null; deadline: number | null; score: number; status: 'active' | 'complete'; answers: Ans[]; createdAt: number; completedAt: number | null; }
interface State { player: { id: string; name: string; friendCode: string }; games: Record<string, Game>; packs: Record<string, number>; settings: Record<string, unknown>; }

const rid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
// ---- persistence: localStorage first, with sessionStorage + IndexedDB mirrors ----
// (file:// pages in Chromium occasionally return null for a key that was just written; the mirrors heal that.)
const fresh = (): State => { const id = rid(); return { player: { id, name: 'Diver-' + id.slice(0, 4), friendCode: id.replace(/[^a-z0-9]/gi, '').slice(0, 6).toUpperCase() }, games: {}, packs: {}, settings: {} }; };
const parse = (raw: string | null): State | null => { try { const s = JSON.parse(raw ?? 'null'); return s?.player && typeof s.games === 'object' ? s : null; } catch { return null; } };
const idb = (): Promise<IDBDatabase | null> => new Promise(res => { try { const r = indexedDB.open('tiefgang', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch { res(null); } });
const idbGet = async (): Promise<string | null> => { const d = await idb(); if (!d) return null; return new Promise(res => { try { const q = d.transaction('kv').objectStore('kv').get(KEY); q.onsuccess = () => res((q.result as string) ?? null); q.onerror = () => res(null); } catch { res(null); } }); };
const idbPut = async (v: string) => { const d = await idb(); if (!d) return; try { d.transaction('kv', 'readwrite').objectStore('kv').put(v, KEY); } catch { /* ignore */ } };

let found = false;
let S: State = (() => { for (const st of [() => localStorage, () => sessionStorage]) { try { const s = parse(st().getItem(KEY)); if (s) { found = true; return s; } } catch { /* storage blocked */ } } return fresh(); })();
const save = () => { const j = JSON.stringify(S); try { localStorage.setItem(KEY, j); } catch { /* full/blocked */ } try { sessionStorage.setItem(KEY, j); } catch { /* ignore */ } void idbPut(j); };
/** Resolves once persistence is settled (an IndexedDB copy is used when both sync stores came back empty). */
const ready: Promise<void> = (async () => { if (!found) { const s = parse(await idbGet()); if (s) S = s; } save(); })();
if (typeof addEventListener !== 'undefined') addEventListener('pagehide', () => save());

const QMAP = new Map(QUESTIONS.map(q => [q.id, q]));
const idxCache = new Map<string, Index>();
const index = (id: string) => { let i = idxCache.get(id); if (!i) { i = buildIndex(parseAnswerSet(QMAP.get(id)!.answers)); idxCache.set(id, i); } return i; };
const ptext = (id: string, lang: Lang) => { const q = QMAP.get(id)!; return lang === 'de' ? q.de : q.en; };

function evaluate(qid: string, raw: string) {
  if (!normalize(raw.slice(0, 256))) return { tier: 'none' as TierId, points: 0, canonical: null as string | null, corrected: false };
  const m = matchAnswer(raw.slice(0, 256), index(qid));
  if (!m.entry) return { tier: 'none' as TierId, points: 0, canonical: null, corrected: false };
  return { tier: m.entry.tier, points: TIER_BY_ID[m.entry.tier].points, canonical: m.entry.canonical, corrected: m.kind !== 'exact' };
}

function recordAnswer(g: Game, raw: string, timedOut: boolean) {
  const qid = g.qids[g.idx]; const ev = timedOut ? { tier: 'none' as TierId, points: 0, canonical: null, corrected: false } : evaluate(qid, raw);
  g.answers.push({ idx: g.idx, qid, raw: raw.slice(0, 256), canonical: ev.canonical, tier: ev.tier, points: ev.points, corrected: ev.corrected, timedOut, at: Date.now() });
  g.score += ev.points;
  if (g.idx + 1 >= g.qids.length) {
    g.status = 'complete'; g.completedAt = Date.now();
    if (g.mode === 'pack') { const [p, c] = g.ref.split(':'); const k = `${p}:${c}`; S.packs[k] = Math.max(S.packs[k] ?? 0, g.score); }
  }
}
function settle(g: Game) {
  if (g.status === 'active' && g.deadline && Date.now() > g.deadline + GRACE_MS && !g.answers.some(a => a.idx === g.idx)) { recordAnswer(g, '', true); save(); }
}
function arm(g: Game) { const t = Date.now(); g.startsAt = t + INTRO_MS; g.deadline = t + INTRO_MS + PROMPT_MS; }
function view(g: Game, lang: Lang) {
  settle(g);
  const answered = g.answers.some(a => a.idx === g.idx), armed = !!g.startsAt;
  return {
    id: g.id, mode: g.mode, ref: g.ref, date: g.date, total: g.qids.length, idx: g.idx, status: g.status,
    phase: g.status === 'complete' ? 'done' : answered ? 'revealed' : armed ? 'asking' : 'idle',
    score: g.score, depth: depthForScore(g.score), serverNow: Date.now(),
    current: armed || answered ? { idx: g.idx, promptId: g.qids[g.idx], prompt: ptext(g.qids[g.idx], lang), startsAt: g.startsAt, deadline: g.deadline } : null,
    answers: g.answers.map(a => ({ idx: a.idx, promptId: a.qid, prompt: ptext(a.qid, lang), raw: a.raw, canonical: a.canonical, tier: a.tier, points: a.points, corrected: a.corrected, timedOut: a.timedOut, blurb: lang === 'de' ? TIER_BY_ID[a.tier].blurbDe : TIER_BY_ID[a.tier].blurbEn })),
    completedAt: g.completedAt, tries: g.tries ?? 0, maxTries: MAX_TRIES,
  };
}
function create(mode: string, ref: string, date: string | null, qids: string[]): Game {
  const g: Game = { tries: 0, id: rid(), mode, ref, date, qids, idx: 0, startsAt: null, deadline: null, score: 0, status: 'active', answers: [], createdAt: Date.now(), completedAt: null };
  arm(g); S.games[g.id] = g; save(); return g;
}
const done = () => Object.values(S.games).filter(g => g.status === 'complete');
const chaptersOf = (packId: string) => { const p = PACKS.find(x => x.id === packId); if (!p) return null; return splitChapters(QUESTIONS.filter(q => p.categories.includes(q.category)).sort((a, b) => a.id.localeCompare(b.id)).map(q => q.id), p.chapterSize); };

function statistics() {
  const games = done(); const daily = games.filter(g => g.mode === 'daily');
  const dates = [...new Set(daily.map(g => g.date as string))].sort(); let best = 0, run = 0, prev = '';
  for (const d of dates) { run = prev && Math.round((Date.parse(d) - Date.parse(prev)) / 86400000) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  const today = etDate(), yest = etDate(Date.now() - 86400000);
  const current = dates.length && (dates[dates.length - 1] === today || dates[dates.length - 1] === yest) ? run : 0;
  const total = games.reduce((s, g) => s + g.score, 0);
  return {
    totalDives: games.length, bestScore: games.reduce((m, g) => Math.max(m, g.score), 0), averageScore: games.length ? Math.round((total / games.length) * 10) / 10 : 0, totalDepth: depthForScore(total),
    currentStreak: current, bestStreak: best, dailyDives: daily.length, bestDaily: daily.reduce((m, g) => Math.max(m, g.score), 0),
    archiveReplays: games.filter(g => g.mode === 'archive').length, unlimitedDives: games.filter(g => g.mode === 'unlimited').length, packChaptersDone: Object.keys(S.packs).length,
    recent: games.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0)).slice(0, 12).map(g => ({ id: g.id, mode: g.mode, ref: g.ref, date: g.date, score: g.score, completedAt: g.completedAt })),
  };
}
const BUDDIES = [5, 14, 30, 45, 60, 75, 100, 150].map((days, i) => ({ days, id: ['plankton-pal', 'sea-squirt', 'lantern-fish', 'coral-knight', 'glass-squid', 'fossil-krill', 'mantis-shrimp', 'leviathan'][i],
  en: ['Plankton Pal', 'Sea Squirt', 'Lantern Fish', 'Coral Knight', 'Glass Squid', 'Fossil Krill', 'Mantis Shrimp', 'Leviathan'][i], de: ['Plankton-Kumpel', 'Seescheide', 'Laternenfisch', 'Korallenritter', 'Glaskrake', 'Fossiler Krill', 'Fangschreckenkrebs', 'Leviathan'][i] }));

function unlimitedQuestions(): string[] {
  const seen = new Set(Object.values(S.games).filter(g => g.mode === 'unlimited').flatMap(g => g.answers.map(a => a.qid)).slice(-70));
  let pool = QUESTIONS.filter(q => !seen.has(q.id)); if (pool.length < PROMPTS_PER_DIVE) pool = [...QUESTIONS];
  const sh = [...pool].sort(() => Math.random() - 0.5); const out: string[] = []; const cat = new Map<string, number>();
  for (const q of sh) { if (out.length >= PROMPTS_PER_DIVE) break; if ((cat.get(q.category) ?? 0) >= 2) continue; if (q.id.startsWith('gen-') && out.some(o => o.startsWith('gen-'))) continue; out.push(q.id); cat.set(q.category, (cat.get(q.category) ?? 0) + 1); }
  for (const q of sh) { if (out.length >= PROMPTS_PER_DIVE) break; if (!out.includes(q.id)) out.push(q.id); }
  return out;
}
const own = (id: string) => { const g = S.games[id]; if (!g) throw new LocalError(404, 'not_found', 'Game not found'); return g; };

export const localSession = async () => { await ready; return localSessionSync(); };
const localSessionSync = () => ({ playerId: S.player.id, token: 'local', name: S.player.name, friendCode: S.player.friendCode, username: null as string | null });
export const exportBackup = (): string => JSON.stringify(S);
export function importBackup(json: string): void { const s = parse(json) ?? (() => { throw new Error('Not a Tiefgang backup'); })(); S = s; save(); }

export async function localApi(path: string, init: { method?: string; body?: any } = {}, lang: Lang = 'en'): Promise<any> {
  await ready;
  const [p, qs = ''] = path.split('?'); const q = new URLSearchParams(qs); const m = init.method ?? (init.body !== undefined ? 'POST' : 'GET'); const b = init.body ?? {};
  let r: RegExpMatchArray | null;
  if (p === '/api/player/profile' && m === 'GET') { const st = statistics(); return { id: S.player.id, name: S.player.name, friendCode: S.player.friendCode, username: null, buddies: BUDDIES.map(x => ({ ...x, earned: st.bestStreak >= x.days })) }; }
  if (p === '/api/player/profile' && m === 'PUT') { const n = String(b.name ?? '').trim().slice(0, 20); if (n.length < 2) throw new LocalError(400, 'invalid_name', 'Name must be 2–20 characters'); S.player.name = n; save(); return { name: n }; }
  if (p === '/api/player/statistics') return statistics();
  if (p === '/api/settings') { if (m === 'PUT') { S.settings = b; save(); } return S.settings; }
  if (p === '/api/daily/current') { const date = etDate(); const g = Object.values(S.games).find(x => x.mode === 'daily' && x.date === date); return { date, dayNumber: dayNumber(date), resetsAt: nextResetMs(), serverNow: Date.now(), prompts: PROMPTS_PER_DIVE, secondsPerPrompt: SECONDS_PER_PROMPT, played: g ? { gameId: g.id, status: g.status, score: g.score } : null }; }
  if (p === '/api/daily/start') { const date = etDate(); const ex = Object.values(S.games).find(x => x.mode === 'daily' && x.date === date); return view(ex ?? create('daily', date, date, selectDaily(QUESTIONS, date)), lang); }
  if (p === '/api/archive' && m === 'GET') {
    const today = dayNumber(etDate()); const page = Math.max(0, Number(q.get('page') ?? 0) | 0), size = 20; const items = [];
    for (let n = today - 1 - page * size; n >= Math.max(1, today - (page + 1) * size); n--) { const date = dateFromDayNumber(n); const mine = done().filter(g => g.date === date); items.push({ date, dayNumber: n, best: mine.length ? Math.max(...mine.map(g => g.score)) : null, plays: mine.length }); }
    return { items, hasMore: today - 1 - (page + 1) * size >= 1, page };
  }
  if (p === '/api/archive/start') { const date = String(b.date ?? ''); if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date >= etDate() || dayNumber(date) < 1) throw new LocalError(400, 'invalid_date', 'Only past days can be replayed'); return view(create('archive', date, date, selectDaily(QUESTIONS, date)), lang); }
  if (p === '/api/unlimited/stats') { const g = done().filter(x => x.mode === 'unlimited'); return { completed: g.length, best: g.reduce((a, x) => Math.max(a, x.score), 0), total: g.reduce((a, x) => a + x.score, 0), nextNumber: g.length + 1 }; }
  if (p === '/api/unlimited/start') return view(create('unlimited', String(Object.values(S.games).filter(x => x.mode === 'unlimited').length + 1), null, unlimitedQuestions()), lang);
  if (p === '/api/packs' && m === 'GET') return PACKS.map(pk => { const ch = chaptersOf(pk.id)!; return { id: pk.id, title: lang === 'de' ? pk.de : pk.en, tagline: lang === 'de' ? pk.tagDe : pk.tagEn, accent: pk.accent, categories: pk.categories, chapters: ch.map((ids, i) => ({ chapter: i, prompts: ids.length, best: S.packs[`${pk.id}:${i}`] ?? null, unlocked: i === 0 || S.packs[`${pk.id}:${i - 1}`] !== undefined })), completed: ch.filter((_, i) => S.packs[`${pk.id}:${i}`] !== undefined).length }; });
  if ((r = p.match(/^\/api\/packs\/([^/]+)\/chapters\/(\d+)\/start$/))) { const ch = chaptersOf(r[1]); const n = Number(r[2]); if (!ch || n >= ch.length) throw new LocalError(404, 'not_found', 'Chapter not found'); if (n > 0 && S.packs[`${r[1]}:${n - 1}`] === undefined) throw new LocalError(403, 'locked', 'Finish the previous chapter first'); return view(create('pack', `${r[1]}:${n}`, null, [...ch[n]].sort(() => Math.random() - 0.5)), lang); }
  if (p === '/api/game/active') { const g = Object.values(S.games).filter(x => x.status === 'active').sort((a, b) => b.createdAt - a.createdAt)[0]; return g ? view(g, lang) : null; }
  if ((r = p.match(/^\/api\/game\/([^/]+)(?:\/(arm|preview|answer|next))?$/))) {
    const g = own(r[1]); const act = r[2];
    if (!act) return view(g, lang);
    settle(g);
    if (act === 'arm') { if (g.status === 'active' && !g.startsAt && !g.answers.some(a => a.idx === g.idx)) { arm(g); save(); } return view(g, lang); }
    if (act === 'preview') {
      const text = String(b.answer ?? '').slice(0, 256), ix = index(g.qids[g.idx]); const m2 = matchAnswer(text, ix);
      return m2.entry ? { correction: m2.kind !== 'exact' ? m2.entry.canonical : null, suggestions: [] } : { correction: null, suggestions: suggestAnswers(text, ix) };
    }
    if (act === 'answer') {
      const raw = String(b.answer ?? ''); if (raw.length > 256) throw new LocalError(400, 'too_long', 'Answer too long');
      if (g.status !== 'active') throw new LocalError(409, 'not_active', 'not_active', { game: view(g, lang) });
      if (!g.startsAt) throw new LocalError(409, 'not_armed', 'Question not started');
      if (g.answers.some(a => a.idx === g.idx)) throw new LocalError(409, 'duplicate', 'duplicate', { game: view(g, lang) });
      const t = Date.now(); if (t < g.startsAt - 400) throw new LocalError(425, 'too_early', 'The clock has not started');
      const timedOut = t > (g.deadline ?? 0) + GRACE_MS;
      // not found = WRONG, but the same prompt can be retried while time is left
      if (!timedOut && evaluate(g.qids[g.idx], raw).tier === 'none' && t < (g.deadline ?? 0) && g.tries + 1 < MAX_TRIES) { g.tries++; save(); return { ...view(g, lang), miss: { raw: raw.slice(0, 256), left: MAX_TRIES - g.tries } }; }
      recordAnswer(g, raw, timedOut); save(); return view(g, lang);
    }
    if (act === 'next') { if (!g.answers.some(a => a.idx === g.idx)) throw new LocalError(409, 'unanswered', 'Answer the current prompt first'); if (g.status === 'active') { g.idx++; g.tries = 0; g.startsAt = null; g.deadline = null; arm(g); save(); } return view(g, lang); }
  }
  if (p === '/api/friends' && m === 'GET') return { friendCode: S.player.friendCode, friends: [], board: [], finishedToday: false };
  if (p.startsWith('/api/friends') || p.startsWith('/api/auth') || p.startsWith('/api/session')) throw new LocalError(501, 'needs_server', 'This needs the Tiefgang server (not available in the offline HTML).');
  throw new LocalError(404, 'not_found', 'Unknown endpoint');
}
export { LocalError };
