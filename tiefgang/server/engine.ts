// Game engine: question store, daily selection, answer evaluation. All scoring is server-side.
import { QUESTIONS } from '../data';
import { PACKS } from '../data/packs';
import { buildIndex, matchAnswer, parseAnswerSet, normalize, suggestAnswers, type Index } from '../shared/match';
import { TIER_BY_ID, PROMPTS_PER_DIVE, type TierId } from '../shared/scoring';
import type { QuestionDef, Lang } from '../shared/types';
import { all, get, run } from './db';
import { etDate as _e, splitChapters, selectDaily } from '../shared/daily';
void _e;

export { etDate, dayNumber, dateFromDayNumber, nextResetMs } from '../shared/daily';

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
export function questionsForDate(date: string): string[] {
  const o = get('SELECT question_ids FROM daily_overrides WHERE game_date = ?', date);
  return o ? JSON.parse(o.question_ids) : selectDaily(allQuestions(), date);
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
  for (const q of shuffled) { if (out.length >= PROMPTS_PER_DIVE) break; if ((perCat.get(q.category) ?? 0) >= 2) continue; if (q.id.startsWith('gen-') && out.some(o => o.id.startsWith('gen-'))) continue; out.push(q); perCat.set(q.category, (perCat.get(q.category) ?? 0) + 1); }
  for (const q of shuffled) { if (out.length >= PROMPTS_PER_DIVE) break; if (!out.includes(q)) out.push(q); }
  return out.map(q => q.id);
}

export function packChapters(packId: string): string[][] | null {
  const pack = PACKS.find(p => p.id === packId);
  if (!pack) return null;
  const ids = allQuestions().filter(q => pack.categories.includes(q.category)).sort((a, b) => a.id.localeCompare(b.id)).map(q => q.id);
  return splitChapters(ids, pack.chapterSize);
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
  return { accepted: true, tier: m.entry.tier, points: TIER_BY_ID[m.entry.tier].points, canonical: m.entry.canonical, corrected: m.kind !== 'exact', kind: m.kind };
}
/** Autocorrect preview: the name the input will be corrected to (if any) and "did you mean" candidates. Never tiers or points. */
export function previewCorrection(questionId: string, raw: string): { correction: string | null; suggestions: string[] } {
  const q = store.get(questionId);
  if (!q) return { correction: null, suggestions: [] };
  const text = raw.slice(0, 256); const m = matchAnswer(text, q.index);
  if (m.entry) return { correction: m.kind !== 'exact' ? m.entry.canonical : null, suggestions: [] };
  return { correction: null, suggestions: suggestAnswers(text, q.index) };
}
export const randomQuestion = (): QuestionDef => { const a = allQuestions(); return a[Math.floor(Math.random() * a.length)]; };
export { run };
