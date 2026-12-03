// Answer validation engine. Transparent hierarchy (docs/research/gameplay_mechanics.md):
// 1 exact normalized match, 2 exact alias, 3 spelling variant (umlaut/ß/spacing/word order/plural),
// 4 sound-alike skeleton, 5 controlled typo matching (Damerau, length-scaled), 6 rejection if uncertain. No AI inside the matcher.
import { TIER_ORDER, type TierId } from './scoring';

export interface AnswerEntry { canonical: string; aliases: string[]; tier: TierId; }
export type MatchKind = 'exact' | 'alias' | 'variant' | 'phonetic' | 'typo' | 'none';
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

/** Damerau–Levenshtein (optimal string alignment): counts a swapped neighbour pair ("Nkie") as ONE edit. */
export function levenshtein(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const n = a.length, m = b.length;
  let p2: number[] = [], p1 = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = [i]; let rowMin = i;
    for (let j = 1; j <= m; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
      cur.push(v); if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    p2 = p1; p1 = cur;
  }
  return p1[m];
}

/**
 * How many single-letter slips are forgiven, by answer length. Short answers are strict
 * (the reference's autocorrect is famously over-generous; ours stays explainable).
 */
export const typoBudget = (len: number): number => (len <= 3 ? 0 : len <= 7 ? 1 : len <= 11 ? 2 : 3);

/** Sound-alike skeleton (EN + DE spelling habits): "Fotball" = "Football", "Schokolade" = "Chokolade", "Keitenkrater" ≈ "Katenkrater". */
export function skeleton(normalized: string): string {
  let s = normalized.replace(/ /g, '');
  const rules: [RegExp, string][] = [[/sch/g, 's'], [/ph/g, 'f'], [/ck/g, 'k'], [/ch/g, 'k'], [/th/g, 't'], [/qu/g, 'kw'], [/x/g, 'ks'], [/c(?=[eiy])/g, 's'], [/c/g, 'k'], [/q/g, 'k'], [/z/g, 's'], [/v/g, 'f'], [/w/g, 'f'], [/y/g, 'i'], [/ie|ei|ey|ay|ai/g, 'i'], [/ee|ea/g, 'i'], [/oo|ou|u/g, 'u'], [/oe|o/g, 'o'], [/ae|e/g, 'e'], [/h(?=[^aeiou]|$)/g, ''], [/(.)\1+/g, '$1']];
  for (const [re, to] of rules) s = s.replace(re, to);
  return s;
}

export interface Term { term: string; compact: string; skel: string; entry: AnswerEntry; viaAlias: boolean }
export interface Index { exact: Map<string, AnswerEntry>; alias: Map<string, AnswerEntry>; loose: Map<string, AnswerEntry>; compact: Map<string, AnswerEntry>; tokens: Map<string, AnswerEntry>; skel: Map<string, Set<AnswerEntry>>; terms: Term[]; }

const tokenKey = (n: string) => n.split(' ').filter(Boolean).sort().join(' ');
export function buildIndex(entries: AnswerEntry[]): Index {
  const exact = new Map<string, AnswerEntry>(), alias = new Map<string, AnswerEntry>(), loose = new Map<string, AnswerEntry>(), compact = new Map<string, AnswerEntry>(), tokens = new Map<string, AnswerEntry>();
  const skel = new Map<string, Set<AnswerEntry>>(); const terms: Term[] = [];
  const addTerm = (raw: string, e: AnswerEntry, viaAlias: boolean) => {
    const n = normalize(raw); if (!n) return;
    const c = n.replace(/ /g, ''), k = skeleton(n);
    if (viaAlias) { if (!alias.has(n) && !exact.has(n)) alias.set(n, e); } else if (!exact.has(n)) exact.set(n, e);
    const lf = foldLoose(raw); if (!loose.has(lf)) loose.set(lf, e);
    if (!compact.has(c)) compact.set(c, e);
    const tk = tokenKey(n); if (!tokens.has(tk)) tokens.set(tk, e);
    if (c.length >= 5) { if (!skel.has(k)) skel.set(k, new Set()); skel.get(k)!.add(e); }
    terms.push({ term: n, compact: c, skel: k, entry: e, viaAlias });
  };
  for (const e of entries) { addTerm(e.canonical, e, false); for (const a of e.aliases) addTerm(a, e, true); }
  return { exact, alias, loose, compact, tokens, skel, terms };
}

export function matchAnswer(input: string, idx: Index): MatchResult {
  const n = normalize(input);
  if (!n) return { kind: 'none', entry: null };
  const ex = idx.exact.get(n); if (ex) return { kind: 'exact', entry: ex };
  const al = idx.alias.get(n); if (al) return { kind: 'alias', entry: al };
  const lo = idx.loose.get(foldLoose(input)); if (lo) return { kind: 'variant', entry: lo };
  const c = n.replace(/ /g, '');
  const cp = idx.compact.get(c); if (cp) return { kind: 'variant', entry: cp };              // "sea horse" = "seahorse", "new-york" = "new york"
  const tk = idx.tokens.get(tokenKey(n)); if (tk && n.includes(' ')) return { kind: 'variant', entry: tk }; // word order: "Shark Goblin"
  for (const sfx of ['s', 'n', 'en', 'e', 'es']) {                                           // simple plurals (EN + DE)
    if (n.endsWith(sfx) && n.length > 4) { const stem = n.slice(0, -sfx.length); const hit = idx.exact.get(stem) ?? idx.alias.get(stem); if (hit) return { kind: 'variant', entry: hit }; }
  }
  for (const sfx of ['s', 'n', 'en', 'e']) { const hit = idx.exact.get(n + sfx) ?? idx.alias.get(n + sfx); if (hit && n.length > 3) return { kind: 'variant', entry: hit }; }
  // sound-alike: same skeleton, only when it points to ONE answer
  if (c.length >= 5) { const set = idx.skel.get(skeleton(n)); if (set && set.size === 1) return { kind: 'phonetic', entry: [...set][0], corrected: [...set][0].canonical }; }
  // controlled typo matching (Damerau distance on spaced and compact forms)
  const budget = typoBudget(c.length);
  if (budget === 0) return { kind: 'none', entry: null };
  let bestD = budget + 1; let best: Term[] = [];
  for (const t of idx.terms) {
    const tb = Math.min(budget, typoBudget(t.compact.length)); if (tb === 0) continue;
    const d = Math.min(levenshtein(n, t.term, tb), levenshtein(c, t.compact, tb), levenshtein(skeleton(n), t.skel, Math.max(0, tb - 1)) + 1);
    if (d > tb) continue;
    if (d >= 2 && n[0] !== t.term[0] && skeleton(n)[0] !== t.skel[0]) continue;               // bigger slips never change the first letter
    if (d < bestD) { bestD = d; best = [t]; } else if (d === bestD) best.push(t);
  }
  if (!best.length) return { kind: 'none', entry: null };
  const distinctEntries = new Set(best.map(b => b.entry)), distinctTerms = new Set(best.map(b => b.term));
  if (distinctEntries.size > 1 && distinctTerms.size > 1) return { kind: 'none', entry: null }; // two different answers equally close → refuse to guess
  // (identical spellings shared by two entries are a data collision: the first = most common tier wins, as for exact matches)
  return { kind: 'typo', entry: best[0].entry, corrected: best[0].entry.canonical };
}

/**
 * "Did you mean …?" candidates for input that matched nothing: nearest answers by edit distance (generous budget ~40 % of the
 * length), sound-alike and prefix hints. Returns canonical names only (never tiers/points). Used by the UI after a wrong try.
 */
export function suggestAnswers(input: string, idx: Index, max = 3): string[] {
  const n = normalize(input); const c = n.replace(/ /g, '');
  if (c.length < 3) return [];
  const sk = skeleton(n); const limit = Math.min(5, Math.max(2, Math.ceil(c.length * 0.4)));
  const best = new Map<AnswerEntry, number>();
  for (const t of idx.terms) {
    let d = Math.min(levenshtein(n, t.term, limit), levenshtein(c, t.compact, limit), sk === t.skel ? 1 : limit + 1);   // sound-alike only when the skeletons are identical
    if (c.length >= 4 && t.compact.startsWith(c) && c.length >= t.compact.length * 0.5) d = Math.min(d, 1);   // half-typed word
    if (d > limit) continue;
    if (d >= 2 && c[0] !== t.compact[0] && sk[0] !== t.skel[0]) continue;                                      // big slips keep the first letter
    const prev = best.get(t.entry); if (prev === undefined || d < prev) best.set(t.entry, d);
  }
  return [...best.entries()].sort((a, b) => a[1] - b[1] || a[0].canonical.length - b[0].canonical.length).slice(0, max).map(([e]) => e.canonical);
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
