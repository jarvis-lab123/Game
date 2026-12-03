// Pure, environment-independent helpers shared by the server and the offline single-file build.
import { PROMPTS_PER_DIVE } from './scoring';
import type { QuestionDef } from './types';

const etFmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Calendar date in US Eastern time (the reference game resets at midnight ET). */
export const etDate = (ms = Date.now()): string => etFmt.format(new Date(ms));
export const DAY_ONE = '2026-12-01'; // ASSUMED: our own numbering
export const dayNumber = (date: string): number => Math.round((Date.parse(date + 'T00:00:00Z') - Date.parse(DAY_ONE + 'T00:00:00Z')) / 86400000) + 1;
export const dateFromDayNumber = (n: number): string => new Date(Date.parse(DAY_ONE + 'T00:00:00Z') + (n - 1) * 86400000).toISOString().slice(0, 10);
/** Next instant at which the ET date changes (bisection, DST-safe). */
export function nextResetMs(from = Date.now()): number {
  const d0 = etDate(from);
  let lo = from, hi = from + 26 * 3600_000;
  while (hi - lo > 1000) { const mid = Math.floor((lo + hi) / 2); if (etDate(mid) === d0) lo = mid; else hi = mid; }
  return hi;
}
export function hash(str: string): number { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function mulberry32(a: number) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Deterministic 7 questions for a date, max 2 per category. */
export function selectDaily(poolIn: QuestionDef[], date: string): string[] {
  const rnd = mulberry32(hash('tiefgang:' + date));
  const pool = [...poolIn].sort((a, b) => a.id.localeCompare(b.id));
  const picked: QuestionDef[] = []; const perCat = new Map<string, number>(); let guard = 0;
  while (picked.length < PROMPTS_PER_DIVE && guard++ < 5000) {
    const q = pool[Math.floor(rnd() * pool.length)];
    if (picked.includes(q) || (perCat.get(q.category) ?? 0) >= 2) continue;
    if (q.id.startsWith('gen-') && picked.some(p => p.id.startsWith('gen-'))) continue;      // at most ONE generated (list-based) question per dive, rest hand-written
    picked.push(q); perCat.set(q.category, (perCat.get(q.category) ?? 0) + 1);
  }
  return picked.map(q => q.id);
}
/** Pack chapters: questions of the pack's categories spread evenly over ceil(n/size) chapters. */
export function splitChapters(ids: string[], size: number): string[][] {
  const n = Math.max(1, Math.ceil(ids.length / size)); const out: string[][] = Array.from({ length: n }, () => []);
  ids.forEach((id, i) => out[i % n].push(id)); return out;
}
