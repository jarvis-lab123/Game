import type { Category } from '../shared/types';
export interface PackDef { id: string; categories: Category[]; chapterSize: number; en: string; de: string; tagEn: string; tagDe: string; accent: string; }
// Themed packs. All free (the reference game charges for some; this project is explicitly free).
export const PACKS: PackDef[] = [
  { id: 'words',     categories: ['words'],                      chapterSize: 5, en: 'Words & Language', de: 'Wörter & Sprache', tagEn: 'fill the notebook, word by word', tagDe: 'füll das Notizbuch, Wort für Wort', accent: '#ffd27a' },
  { id: 'movies',    categories: ['movies'],                     chapterSize: 4, en: 'At the Movies',    de: 'Im Kino',          tagEn: 'a night drive down the boulevard', tagDe: 'eine Nachtfahrt über den Boulevard', accent: '#ff7aa2' },
  { id: 'sports',    categories: ['sports'],                     chapterSize: 4, en: 'Sports',           de: 'Sport',            tagEn: 'run the gauntlet, court to podium', tagDe: 'vom Spielfeld bis aufs Podest', accent: '#7affc1' },
  { id: 'geography', categories: ['geography'],                  chapterSize: 5, en: 'Geography',        de: 'Geografie',        tagEn: 'around the world in seven answers', tagDe: 'in sieben Antworten um die Welt', accent: '#7ac8ff' },
  { id: 'nature',    categories: ['animals', 'nature'],          chapterSize: 4, en: 'Animals & Nature', de: 'Tiere & Natur',    tagEn: 'from reef to rainforest', tagDe: 'vom Riff bis zum Regenwald', accent: '#9cff7a' },
  { id: 'science',   categories: ['science', 'tech'],            chapterSize: 4, en: 'Science & Tech',   de: 'Wissenschaft & Technik', tagEn: 'elements, bytes and bones', tagDe: 'Elemente, Bytes und Knochen', accent: '#c07aff' },
  { id: 'culture',   categories: ['food', 'history', 'culture', 'objects'], chapterSize: 5, en: 'Food, History & Culture', de: 'Essen, Geschichte & Kultur', tagEn: 'taste it, trace it, tell it', tagDe: 'schmecken, verfolgen, erzählen', accent: '#ffa07a' },
];
