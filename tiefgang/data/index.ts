import type { QuestionDef } from '../shared/types';
import { Q1 } from './questions-1';
import { Q2 } from './questions-2';
import { Q3 } from './questions-3';
import { Q4 } from './questions-4';
import { Q5 } from './questions-5';
import { Q6 } from './questions-6';
import { Q7 } from './questions-7';
import { Q8 } from './questions-8';
import { EXTRAS } from './extras';
import { GENERATED } from './generated';

/** Merge extra answers group-wise (6 tier groups). An answer already present in a more common group keeps that tier. */
function merge(base: string, extra: string): string {
  const b = base.split('|'), e = extra.split('|');
  while (b.length < 6) b.push('');
  const seen = new Set<string>();
  const key = (s: string) => s.split('=')[0].trim().toLowerCase();
  const out = b.map((g, i) => {
    const items = g.split(',').map(s => s.trim()).filter(Boolean);
    items.forEach(s => s.split('=').forEach(a => seen.add(a.trim().toLowerCase())));
    const add = (e[i] ?? '').split(',').map(s => s.trim()).filter(Boolean).filter(s => !seen.has(key(s)));
    add.forEach(s => s.split('=').forEach(a => seen.add(a.trim().toLowerCase())));
    return [...items, ...add].join(', ');
  });
  return out.join(' | ');
}
const ALL = [...Q1, ...Q2, ...Q3, ...Q4, ...Q5, ...Q6, ...Q7, ...Q8, ...GENERATED];
export const QUESTIONS: QuestionDef[] = ALL.map(q => (EXTRAS[q.id] ? { ...q, answers: merge(q.answers, EXTRAS[q.id]) } : q));
