// Answer validation engine. Transparent hierarchy (docs/research/gameplay_mechanics.md):
// 1 exact normalized match, 2 exact alias, 3 approved spelling variant (umlaut/ß folding),
// 4 controlled typo matching, 5 rejection if uncertain. No AI inside the matcher.
import { TIER_ORDER, type TierId } from './scoring';

export interface AnswerEntry { canonical: string; aliases: string[]; tier: TierId; }
export type MatchKind = 'exact' | 'alias' | 'variant' | 'typo' | 'none';
export interface MatchResult { kind: MatchKind; entry: AnswerEntry | null; corrected?: string; }

/** Lowercase, fold umlauts/ß/diacritics, drop punctuation, collapse spaces, drop leading articles. */
export function normalize(input: string): string {
  let s = input.toLowerCase().trim();
  s = s.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  s = s.replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(the|der|die|das|ein|eine|a|an|le|la|el) /, '');
  return s;
}

/** Plain-letter fold only (ä→a), so "Zurich" and "Zürich" meet even when users skip the e. */
function foldLoose(input: string): string {
  return input.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^(the|der|die|das|ein|eine|a|an) /, '');
}

export function levenshtein(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

/** Allowed typo distance by length: short words must match exactly (avoids "sea donkey" = "sea monkey" surprises). */
export const typoBudget = (len: number): number => (len < 5 ? 0 : len < 9 ? 1 : 2);

export interface Index { exact: Map<string, AnswerEntry>; alias: Map<string, AnswerEntry>; loose: Map<string, AnswerEntry>; terms: { term: string; entry: AnswerEntry; viaAlias: boolean }[]; }

export function buildIndex(entries: AnswerEntry[]): Index {
  const exact = new Map<string, AnswerEntry>(), alias = new Map<string, AnswerEntry>(), loose = new Map<string, AnswerEntry>();
  const terms: Index['terms'] = [];
  for (const e of entries) {
    const n = normalize(e.canonical);
    if (!exact.has(n)) exact.set(n, e);
    loose.set(foldLoose(e.canonical), loose.get(foldLoose(e.canonical)) ?? e);
    terms.push({ term: n, entry: e, viaAlias: false });
    for (const a of e.aliases) {
      const na = normalize(a);
      if (!alias.has(na) && !exact.has(na)) alias.set(na, e);
      loose.set(foldLoose(a), loose.get(foldLoose(a)) ?? e);
      terms.push({ term: na, entry: e, viaAlias: true });
    }
  }
  return { exact, alias, loose, terms };
}

export function matchAnswer(input: string, idx: Index): MatchResult {
  const n = normalize(input);
  if (!n) return { kind: 'none', entry: null };
  const ex = idx.exact.get(n);
  if (ex) return { kind: 'exact', entry: ex };
  const al = idx.alias.get(n);
  if (al) return { kind: 'alias', entry: al };
  const lo = idx.loose.get(foldLoose(input));
  if (lo) return { kind: 'variant', entry: lo };
  // simple plural / German plural folding
  for (const sfx of ['s', 'n', 'en', 'e']) {
    if (n.endsWith(sfx) && n.length > 4) {
      const stem = n.slice(0, -sfx.length);
      const hit = idx.exact.get(stem) ?? idx.alias.get(stem);
      if (hit) return { kind: 'variant', entry: hit };
    }
  }
  const budget = typoBudget(n.length);
  if (budget === 0) return { kind: 'none', entry: null };
  let best: { d: number; entry: AnswerEntry; term: string }[] = [];
  let bestD = budget + 1;
  for (const t of idx.terms) {
    if (typoBudget(t.term.length) === 0) continue;
    const d = levenshtein(n, t.term, budget);
    if (d > budget) continue;
    if (d < bestD) { bestD = d; best = [{ d, entry: t.entry, term: t.term }]; }
    else if (d === bestD) best.push({ d, entry: t.entry, term: t.term });
  }
  if (!best.length) return { kind: 'none', entry: null };
  // Ambiguity guard: two different answers equally close -> reject (uncertain).
  const distinct = new Set(best.map(b => b.entry.canonical));
  if (distinct.size > 1) return { kind: 'none', entry: null };
  return { kind: 'typo', entry: best[0].entry, corrected: best[0].entry.canonical };
}

/**
 * Compact curated format: six tier groups separated by "|" from most common to rarest.
 * Inside a group answers are separated by ","; aliases of one answer by "=".
 *   "Nike=Nikee, Adidas | Puma | ..."
 */
export function parseAnswerSet(spec: string): AnswerEntry[] {
  const groups = spec.split('|');
  const out: AnswerEntry[] = [];
  groups.forEach((g, i) => {
    const tier = TIER_ORDER[i];
    if (!tier) throw new Error(`Too many tier groups (${groups.length}) in: ${spec.slice(0, 40)}`);
    for (const raw of g.split(',')) {
      const parts = raw.split('=').map(s => s.trim()).filter(Boolean);
      if (!parts.length) continue;
      out.push({ canonical: parts[0], aliases: parts.slice(1), tier });
    }
  });
  return out;
}
