// Depth engine. CONFIRMED: every point sinks the diver 10 m ("+10 PTS · sink 100m").
export const METERS_PER_POINT = 10;
export const depthForScore = (score: number): number => Math.max(0, Math.round(score * METERS_PER_POINT));

export interface Zone { id: string; from: number; to: number; en: string; de: string; }
export const ZONES: Zone[] = [
  { id: 'sunlight', from: 0,    to: 200,  en: 'Sunlight Zone',  de: 'Lichtzone' },
  { id: 'twilight', from: 200,  to: 1000, en: 'Twilight Zone',  de: 'Dämmerzone' },
  { id: 'midnight', from: 1000, to: 3000, en: 'Midnight Zone',  de: 'Mitternachtszone' },
  { id: 'abyssal',  from: 3000, to: 6000, en: 'Abyssal Zone',   de: 'Tiefseebecken' },
  { id: 'hadal',    from: 6000, to: 7001, en: 'Hadal Zone',     de: 'Hadal – Tiefseegraben' },
];
export const zoneForDepth = (m: number): Zone => ZONES.find(z => m >= z.from && m < z.to) ?? ZONES[ZONES.length - 1];

export interface Landmark { m: number; en: string; de: string; }
export const LANDMARKS: Landmark[] = [
  { m: 0,    en: 'SURFACE',                          de: 'OBERFLÄCHE' },
  { m: 100,  en: 'recreational divers turn back',    de: 'Freizeittaucher drehen um' },
  { m: 200,  en: 'sunlight is nearly gone',          de: 'das Sonnenlicht verschwindet' },
  { m: 500,  en: 'sperm whales hunt down here',      de: 'Pottwale jagen hier unten' },
  { m: 1000, en: 'the midnight zone — no light',     de: 'Mitternachtszone – kein Licht' },
  { m: 2000, en: 'anglerfish keep their lanterns lit', de: 'Anglerfische tragen ihre Laternen' },
  { m: 3800, en: 'the wreck of the Titanic',         de: 'das Wrack der Titanic' },
  { m: 4500, en: 'the abyssal plain',                de: 'die Tiefseeebene' },
  { m: 6000, en: 'the hadal zone — named for Hades', de: 'Hadal – benannt nach Hades' },
  { m: 7000, en: 'the trench floor — a perfect dive', de: 'der Grabenboden – ein perfekter Tauchgang' },
];
