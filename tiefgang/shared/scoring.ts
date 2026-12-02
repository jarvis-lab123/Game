// Rarity tiers and scoring. Values CONFIRMED against the live reference game (see docs/research/scoring_system.md).
export type TierId = 'none' | 'plankton' | 'clever' | 'schooler' | 'rare' | 'deepcut' | 'krillion';

export interface Tier { id: TierId; points: number; en: string; de: string; blurbEn: string; blurbDe: string; }

export const TIERS: Tier[] = [
  { id: 'none',     points: 0,   en: 'NOT FOUND',   de: 'NICHT GEFUNDEN', blurbEn: 'Not in the answer set.',                       blurbDe: 'Steht nicht in der Antwortliste.' },
  { id: 'plankton', points: 10,  en: 'PLANKTON',    de: 'PLANKTON',       blurbEn: 'The answer everyone blurts out.',              blurbDe: 'Die Antwort, die jeder sofort ruft.' },
  { id: 'clever',   points: 15,  en: 'TOO CLEVER',  de: 'ZU CLEVER',      blurbEn: 'The go-to "obscure" pick that is not obscure.', blurbDe: 'Die „ausgefallene“ Standardwahl, die gar nicht so selten ist.' },
  { id: 'schooler', points: 30,  en: 'SCHOOLER',    de: 'SCHWARMFISCH',   blurbEn: 'A solid answer many divers find.',             blurbDe: 'Eine solide Antwort, die viele finden.' },
  { id: 'rare',     points: 60,  en: 'RARE',        de: 'SELTEN',         blurbEn: 'Few divers get this far down.',                blurbDe: 'Nur wenige tauchen so tief.' },
  { id: 'deepcut',  points: 85,  en: 'DEEP CUT',    de: 'TIEFENSCHNITT',  blurbEn: 'Real knowledge. Almost nobody types this.',    blurbDe: 'Echtes Wissen. Das tippt fast niemand.' },
  { id: 'krillion', points: 100, en: 'ONE IN A KRILLION', de: 'EINER VON EINER MILLION', blurbEn: 'The gem of the question.',        blurbDe: 'Das Juwel der Frage.' },
];

export const TIER_BY_ID: Record<TierId, Tier> = Object.fromEntries(TIERS.map(t => [t.id, t])) as Record<TierId, Tier>;
/** Order used by the data format: six groups from most common to rarest. */
export const TIER_ORDER: TierId[] = ['plankton', 'clever', 'schooler', 'rare', 'deepcut', 'krillion'];

export const pointsFor = (tier: TierId): number => TIER_BY_ID[tier].points;

export const PROMPTS_PER_DIVE = 7;
export const SECONDS_PER_PROMPT = 25;
export const MAX_DIVE_SCORE = PROMPTS_PER_DIVE * 100;
