import type { TierId } from './scoring';
export type Lang = 'en' | 'de';
export type Category = 'words' | 'movies' | 'sports' | 'geography' | 'animals' | 'science' | 'food' | 'history' | 'tech' | 'culture' | 'nature' | 'objects';

export interface QuestionDef { id: string; category: Category; en: string; de: string; answers: string; difficulty?: 1 | 2 | 3; }
export interface PublicPrompt { id: string; text: string; }

export interface AnswerResult {
  accepted: boolean; tier: TierId; points: number; answer: string; canonical: string | null;
  corrected: boolean; depth: number; score: number; explanation: string;
}
export type Mode = 'daily' | 'archive' | 'unlimited' | 'pack';
