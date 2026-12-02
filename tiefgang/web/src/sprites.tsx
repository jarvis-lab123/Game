// Original pixel art, drawn as character grids (no assets copied from any other game).
import React from 'react';

type Pal = Record<string, string>;
const cache = new Map<string, string>();

/** Convert an ASCII sprite to a compact set of SVG rects (run-length per row). */
function toRects(rows: string[], pal: Pal): { w: number; h: number; rects: { x: number; y: number; w: number; c: string }[] } {
  const rects: { x: number; y: number; w: number; c: string }[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || ch === ' ' || !pal[ch]) { x++; continue; }
      let e = x; while (e + 1 < row.length && row[e + 1] === ch) e++;
      rects.push({ x, y, w: e - x + 1, c: pal[ch] }); x = e + 1;
    }
  });
  return { w: Math.max(...rows.map(r => r.length)), h: rows.length, rects };
}

export const Sprite: React.FC<{ rows: string[]; pal: Pal; scale?: number; flip?: boolean; className?: string; style?: React.CSSProperties; title?: string }> = ({ rows, pal, scale = 4, flip, className, style, title }) => {
  const key = rows.join('') + JSON.stringify(pal);
  void cache; void key;
  const { w, h, rects } = toRects(rows, pal);
  return (
    <svg className={className} style={{ imageRendering: 'pixelated', ...style }} width={w * scale} height={h * scale} viewBox={`0 0 ${w} ${h}`} shapeRendering="crispEdges" role={title ? 'img' : 'presentation'} aria-label={title} aria-hidden={title ? undefined : true}>
      <g transform={flip ? `translate(${w} 0) scale(-1 1)` : undefined}>{rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.c} />)}</g>
    </svg>
  );
};

const KRILL = [
  '....oo.....',
  '...orro....',
  '..orrrrro..',
  '.orrrwrrrro',
  'orrrrrrrrro',
  '.orrrrrrro.',
  '..oorrroo..',
  '...l.l.l...',
];
const krillPal: Pal = { o: '#9e2442', r: '#ff5d7a', w: '#fff3f6', l: '#ffb3c1' };
export const Krill = (p: { scale?: number; className?: string; style?: React.CSSProperties }) => <Sprite rows={KRILL} pal={krillPal} {...p} title="krill diver" />;

const BOAT = [
  '..........f...',
  '..........ff..',
  '.......w..f...',
  '.....wwww.k...',
  '..hhhhhhhhhh..',
  '.hhhhhhhhhhhhh',
  '..bbbbbbbbbb..',
];
const boatPal: Pal = { f: '#ff5d7a', w: '#e8f3ff', k: '#3a4a5c', h: '#2b3a55', b: '#6a7a90' };
export const Boat = (p: { scale?: number; className?: string }) => <Sprite rows={BOAT} pal={boatPal} {...p} />;

const FISH = ['..ddd...d', '.ddddd.dd', 'dddddddd.', '.ddddd.dd', '..ddd...d'];
export const Fish = ({ color = '#0a1a30', ...p }: { color?: string; scale?: number; flip?: boolean; className?: string; style?: React.CSSProperties }) => <Sprite rows={FISH} pal={{ d: color }} {...p} />;

const JELLY = ['..jjjj..', '.jjjjjj.', 'jjjjjjjj', 'j.j.j.j.', '.j.j.j.j', 'j..j..j.'];
export const Jelly = ({ color = '#7be8ff', ...p }: { color?: string; scale?: number; className?: string; style?: React.CSSProperties }) => <Sprite rows={JELLY} pal={{ j: color }} {...p} />;

const ANGLER = [
  '......y.....',
  '.....y......',
  '....yyy.....',
  '..dddddddd..',
  '.dddddddddd.',
  'ddwdddwwwwdd',
  '.dddddwwwwd.',
  '..dddddddd.d',
];
export const Angler = (p: { scale?: number; flip?: boolean; className?: string; style?: React.CSSProperties }) => <Sprite rows={ANGLER} pal={{ d: '#101d33', y: '#ffe27a', w: '#c9d6e8' }} {...p} />;

const SQUID = ['..ssss..', '.ssssss.', 'ssswssws', 'ssssssss', '.s.ss.s.', '.s.ss.s.', '.s.ss.s.', '..s..s..'];
export const Squid = ({ color = '#7a2f5e', ...p }: { color?: string; scale?: number; className?: string; style?: React.CSSProperties }) => <Sprite rows={SQUID} pal={{ s: color, w: '#fff' }} {...p} />;

const KELP = ['..g..', '.gg..', '..gg.', '..g..', '.gg..', 'gg...', '.gg..', '..gg.', '..g..', '.gg..', '.g...', '.gg..', '..g..', '.gg..'];
export const Kelp = ({ color = '#0b3a3a', ...p }: { color?: string; scale?: number; flip?: boolean; className?: string; style?: React.CSSProperties }) => <Sprite rows={KELP} pal={{ g: color }} {...p} />;

const PUFFER = [
  '....yyyy....',
  '..yyyyyyyy..',
  '.yyyyyyyyyy.',
  'yyywwyyyyyyt',
  'yyykwyyyyytt',
  'yyyyyyyyyyyt',
  '.yyyyyyyyyy.',
  '..yyyyyyyy..',
  '....y..y....',
];
export const Puffer = ({ mad, ...p }: { mad?: boolean; scale?: number; className?: string; style?: React.CSSProperties }) =>
  <Sprite rows={PUFFER} pal={{ y: mad ? '#ff9b3d' : '#ffd24d', w: '#fff', k: '#111', t: '#ff9b3d' }} {...p} title="puffer" />;

const CRAB = ['.c......c.', 'cc.cccc.cc', '.cccccccc.', 'cc.cwwc.cc', '.c.c..c.c.'];
export const Crab = (p: { scale?: number; className?: string; style?: React.CSSProperties }) => <Sprite rows={CRAB} pal={{ c: '#d4503b', w: '#fff' }} {...p} />;

export const TIER_SPRITE_COLOR: Record<string, string> = {
  none: '#6c7a8d', plankton: '#9fb4c9', clever: '#c9b36b', schooler: '#6bd1a0', rare: '#5ec8ff', deepcut: '#b58bff', krillion: '#ffd24d',
};
