// Game engine: question store, daily selection, answer evaluation. All scoring is server-side.
import { QUESTIONS } from '../data';
import { PACKS } from '../data/packs';
import { buildIndex, matchAnswer, parseAnswerSet, normalize, type Index } from '../shared/match';
import { TIER_BY_ID, PROMPTS_PER_DIVE, type TierId } from '../shared/scoring';
import type { QuestionDef, Lang } from '../shared/types';
import { all, get, run } from './db';

// ---------- time (America/New_York, confirmed: "each new day starting at midnight ET") ----------
const etFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
export const etDate = (ms = Date.now()): string => etFmt.format(new Date(ms));
export const DAY_ONE = '2026-12-01'; // ASSUMED: our own numbering, independent of the reference game
export const dayNumber = (date: string): number => Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(DAY_ONE + 'T00:00:00Z')) / 86400000) + 1;
export const dateFromDayNumber = (n: number): string => new Date(Date.parse(DAY_ONE + 'T00:00:00Z') + (n - 1) * 86400000).toISOString().slice(0, 10);
/** Next instant at which the ET date changes (bisection, DST-safe). */
export function nextResetMs(from = Date.now()): number {
  const d0 = etDate(from);
  let lo = from, hi = from + 26 * 3600_000;
  while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (etDate(mid) === d0) lo = mid; else hi = mid; }
  return hi;
}

// ---------- question store (code data + admin overrides) ----------
interface Loaded { def: QuestionDef; index: Index; }
let store = new Map<string, Loaded>();
export function reloadQuestions(): void {
  const next = new Map<string, Loaded>();
  const ov = new Map(all('SELECT id, json, deleted FROM question_overrides').map(r => [r.id as string, r]));
  const defs: QuestionDef[] = QUESTIONS.filter(q => !ov.get(q.id)?.deleted).map(q => (ov.get(q.id)?.json ? JSON.parse(ov.get(q.id)!.json) : q));
  for (const r of ov.values()) if (r.json && !r.deleted && !QUESTIONS.some(q => q.id === r.id)) defs.push(JSON.parse(r.json));
  for (const def of defs) next.set(def.id, { def, index: buildIndex(parseAnswerSet(def.answers)) });
  store = next;
}
reloadQuestions();
export const allQuestions = (): QuestionDef[] => [...store.values()].map(l => l.def);
export const getQuestion = (id: string): Loaded | undefined => store.get(id);
export const promptText = (q: QuestionDef, lang: Lang): string => (lang === 'de' ? q.de : q.en);

// ---------- deterministic daily selection ----------
function hash(str: string): number { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function questionsForDate(date: string): string[] {
  const o = get('SELECT question_ids FROM daily_overrides WHERE game_date = ?', date);
  if (o) return JSON.parse(o.question_ids);
  const rnd = mulberry32(hash('tiefgang:' + date));
  const pool = allQuestions().sort((a, b) => a.id.localeCompare(b.id));
  const picked: QuestionDef[] = [];
  const perCat = new Map<string, number>();
  let guard = 0;
  while (picked.length < PROMPTS_PER_DIVE && guard++ < 5000) {
    const q = pool[Math.floor(rnd() * pool.length)];
    if (picked.includes(q)) continue;
    if ((perCat.get(q.category) ?? 0) >= 2) continue; // variety: max 2 per category
    picked.push(q); perCat.set(q.category, (perCat.get(q.category) ?? 0) + 1);
  }
  return picked.map(q => q.id);
}

/** Unlimited: random questions the player has not seen recently. */
export function questionsForUnlimited(playerId: string): string[] {
  const seen = new Set(all(`SELECT ga.question_id AS q FROM game_answers ga JOIN games g ON g.id = ga.game_id
    WHERE g.player_id = ? AND g.mode = 'unlimited' ORDER BY ga.answered_at DESC LIMIT 70`, playerId).map(r => r.q as string));
  const pool = allQuestions();
  let fresh = pool.filter(q => !seen.has(q.id));
  if (fresh.length < PROMPTS_PER_DIVE) fresh = pool;
  const out: QuestionDef[] = [];
  const perCat = new Map<string, number>();
  const shuffled = [...fresh].sort(() => Math.random() - 0.5);
  for (const q of shuffled) { if (out.length >= PROMPTS_PER_DIVE) break; if ((perCat.get(q.category) ?? 0) >= 2) continue; out.push(q); perCat.set(q.category, (perCat.get(q.category) ?? 0) + 1); }
  for (const q of shuffled) { if (out.length >= PROMPTS_PER_DIVE) break; if (!out.includes(q)) out.push(q); }
  return out.map(q => q.id);
}

export function packChapters(packId: string): string[][] | null {
  const pack = PACKS.find(p => p.id === packId);
  if (!pack) return null;
  const ids = allQuestions().filter(q => pack.categories.includes(q.category)).sort((a, b) => a.id.localeCompare(b.id)).map(q => q.id);
  const chapters = Math.max(1, Math.ceil(ids.length / pack.chapterSize));
  const out: string[][] = Array.from({ length: chapters }, () => []);
  ids.forEach((id, i) => out[i % chapters].push(id));       // spread so chapters stay balanced
  return out;
}

// ---------- evaluation ----------
export interface Evaluation { accepted: boolean; tier: TierId; points: number; canonical: string | null; corrected: boolean; kind: string; }
export function evaluate(questionId: string, raw: string): Evaluation {
  const q = store.get(questionId);
  if (!q) throw new Error('unknown question');
  const text = raw.slice(0, 256);
  if (!normalize(text)) return { accepted: false, tier: 'none', points: 0, canonical: null, corrected: false, kind: 'empty' };
  const m = matchAnswer(text, q.index);
  if (!m.entry) return { accepted: false, tier: 'none', points: 0, canonical: null, corrected: false, kind: 'none' };
  return { accepted: true, tier: m.entry.tier, points: TIER_BY_ID[m.entry.tier].points, canonical: m.entry.canonical, corrected: m.kind === 'typo' || m.kind === 'variant' || m.kind === 'alias', kind: m.kind };
}
/** Autocorrect preview shows only the matched name, never tier or points. */
export function previewCorrection(questionId: string, raw: string): string | null {
  const q = store.get(questionId);
  if (!q) return null;
  const m = matchAnswer(raw.slice(0, 256), q.index);
  return m.entry && m.kind !== 'exact' ? m.entry.canonical : null;
}
export const randomQuestion = (): QuestionDef => { const a = allQuestions(); return a[Math.floor(Math.random() * a.length)]; };
export { run };
