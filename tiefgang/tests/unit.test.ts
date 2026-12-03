import { describe, it, expect } from 'vitest';
import { suggestAnswers, buildIndex, matchAnswer, normalize, parseAnswerSet, levenshtein } from '../shared/match';
import { TIERS, pointsFor, MAX_DIVE_SCORE } from '../shared/scoring';
import { depthForScore, zoneForDepth } from '../shared/depth';
import { QUESTIONS } from '../data';
import { passDeadline, randomFuse, FUSE_MIN_MS, FUSE_MAX_MS } from '../server/party';

const set = parseAnswerSet('Nike, Adidas=Addidas | Puma | Reebok | Sea Monkey=Sea Donkey | Zürich=Zuerich | Krillion One');
const idx = buildIndex(set);

describe('scoring tiers (confirmed values)', () => {
  it('maps the six tiers to 10/15/30/60/85/100', () => {
    expect(['plankton', 'clever', 'schooler', 'rare', 'deepcut', 'krillion'].map(t => pointsFor(t as any))).toEqual([10, 15, 30, 60, 85, 100]);
    expect(TIERS.find(t => t.id === 'none')!.points).toBe(0);
    expect(MAX_DIVE_SCORE).toBe(700);
  });
  it('depth is 10 m per point', () => { expect(depthForScore(10)).toBe(100); expect(depthForScore(700)).toBe(7000); expect(zoneForDepth(6500).id).toBe('hadal'); });
});

describe('answer matching hierarchy', () => {
  it('normalizes case, spaces, punctuation, umlauts, articles', () => {
    expect(normalize('  The  NIKE!! ')).toBe('nike');
    expect(normalize('Zürich')).toBe('zuerich');
    expect(normalize('Größe')).toBe('groesse');
  });
  it('exact → alias → variant → typo → none', () => {
    expect(matchAnswer('nike', idx).kind).toBe('exact');
    expect(matchAnswer('Addidas', idx)).toMatchObject({ kind: 'alias', entry: { canonical: 'Adidas' } });
    expect(matchAnswer('Zurich', idx).entry?.canonical).toBe('Zürich');
    expect(matchAnswer('Reeboc', idx).entry?.canonical).toBe('Reebok');
    expect(matchAnswer('Pumaa', idx)).toMatchObject({ kind: 'typo', entry: { canonical: 'Puma' } });
    expect(matchAnswer('banana', idx).kind).toBe('none');
    expect(matchAnswer('', idx).kind).toBe('none');
  });
  it('very short input (≤3 letters) must match exactly', () => { expect(matchAnswer('Nik', idx).kind).toBe('none'); expect(matchAnswer('Pum', idx).kind).toBe('none'); });
  it('rejects ambiguous typos instead of guessing', () => {
    const i = buildIndex(parseAnswerSet('Berlin, Bernin2'));
    expect(matchAnswer('Bernin', i).kind).toBe('none');
  });
  it('levenshtein basics', () => { expect(levenshtein('kitten', 'sitting', 5)).toBe(3); expect(levenshtein('a', 'a')).toBe(0); });
  it('handles very long input and special characters without throwing', () => {
    expect(matchAnswer('x'.repeat(5000), idx).kind).toBe('none');
    expect(matchAnswer('💥 <script>', idx).kind).toBe('none');
  });
});

describe('autocorrect v2', () => {
  const real = (id: string) => buildIndex(parseAnswerSet(QUESTIONS.find(q => q.id === id)!.answers));
  const at = (id: string, input: string) => matchAnswer(input, real(id)).entry?.canonical;
  it('forgives a swapped neighbour pair as one slip', () => { expect(matchAnswer('Nkie', idx).entry?.canonical).toBe('Nike'); expect(matchAnswer('Adiads', idx).entry?.canonical).toBe('Adidas'); });
  it('ignores spacing, hyphens and word order', () => { expect(matchAnswer('sea-monkey', idx).entry?.canonical).toBe('Sea Monkey'); expect(matchAnswer('monkey sea', idx).entry?.canonical).toBe('Sea Monkey'); expect(matchAnswer('seamonkey', idx).entry?.canonical).toBe('Sea Monkey'); });
  it('accepts sound-alike spellings (EN + DE habits)', () => { expect(at('spo-04', 'footbal')).toBeDefined(); expect(at('foo-01', 'spagetti')).toBe('spaghetti'); expect(at('foo-01', 'maccaroni')).toBe('macaroni'); expect(at('geo-13', 'kolumbien')).toBe('Colombia'); });
  it('scales the typo budget with word length', () => { expect(at('geo-13', 'Argentinia')).toBe('Argentina'); expect(at('geo-13', 'Venezuella')).toBe('Venezuela'); expect(at('geo-13', 'Brazzil')).toBe('Brazil'); });
  it('never guesses between two equally close answers', () => { const i = buildIndex(parseAnswerSet('Mali, Malta')); expect(matchAnswer('Malt', i).kind).toBe('none'); });
  it('big slips must keep the first letter', () => { expect(at('geo-13', 'Xrgentina')).toBe('Argentina'); expect(matchAnswer('zzgentina', real('geo-13')).kind).toBe('none'); });
});

describe('did-you-mean suggestions', () => {
  const real = (id: string) => buildIndex(parseAnswerSet(QUESTIONS.find(q => q.id === id)!.answers));
  it('suggests near answers for things the matcher refuses', () => {
    expect(suggestAnswers('Argentini', real('geo-13'))).toContain('Argentina');
    expect(suggestAnswers('Venzuela', real('geo-13'))).toContain('Venezuela');
    expect(suggestAnswers('Parag', real('geo-13'))).toContain('Paraguay');   // half-typed word
  });
  it('suggests nothing for gibberish or very short input', () => { expect(suggestAnswers('qqqqqqqq', real('geo-13'))).toEqual([]); expect(suggestAnswers('ab', real('geo-13'))).toEqual([]); });
  it('never returns more than the requested number', () => { expect(suggestAnswers('Colom', real('geo-13'), 2).length).toBeLessThanOrEqual(2); });
});

describe('puffer fuse rules (confirmed from reference FAQ)', () => {
  it('initial fuse is between 10 and 30 s', () => { for (let i = 0; i < 200; i++) { const f = randomFuse(); expect(f).toBeGreaterThanOrEqual(FUSE_MIN_MS); expect(f).toBeLessThanOrEqual(FUSE_MAX_MS); } });
  it('passing keeps the remaining time', () => expect(passDeadline(1_000 + 20_000, 1_000)).toBe(21_000));
  it('under 8 s remaining resets to 8 s', () => expect(passDeadline(1_000 + 3_000, 1_000)).toBe(9_000));
});
