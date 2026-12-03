import { describe, it, expect } from 'vitest';
import { QUESTIONS } from '../data';
import { parseAnswerSet } from '../shared/match';

describe('question data lint', () => {
  it('has at least 100 questions with unique ids', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(300);
    expect(new Set(QUESTIONS.map(q => q.id)).size).toBe(QUESTIONS.length);
  });
  it('has a large answer base (>10,000 answers incl. aliases tracked separately)', () => {
    const total = QUESTIONS.reduce((n, q) => n + parseAnswerSet(q.answers).length, 0);
    expect(total).toBeGreaterThan(25000);
  });
  it('every question has EN+DE prompts and a sane answer set', () => {
    for (const q of QUESTIONS) {
      expect(q.en.length, q.id).toBeGreaterThan(8);
      expect(q.de.length, q.id).toBeGreaterThan(8);
      const a = parseAnswerSet(q.answers);
      expect(a.length, `${q.id} answers`).toBeGreaterThanOrEqual(q.id.startsWith('gen-') ? 3 : 8);
      for (const e of a) {
        for (const t of [e.canonical, ...e.aliases]) {
          expect(/[()?]/.test(t), `${q.id}: "${t}" contains ( ) or ?`).toBe(false);
        }
      }
    }
  });
});
