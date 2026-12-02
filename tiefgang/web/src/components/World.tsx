// The underwater world: a tall scrolling scene whose camera follows the diver's depth.
import React, { useMemo } from 'react';
import { LANDMARKS, ZONES, zoneForDepth } from '@shared/depth';
import { useApp } from '../store';
import { Angler, Boat, Crab, Fish, Jelly, Kelp, Krill, Squid } from '../sprites';

export const PX_PER_M = 0.62;
export const DIVER_Y = 210;
const SURFACE_Y = 420;                     // world y of the waterline
export const WORLD_H = SURFACE_Y + 7000 * PX_PER_M + 900;
const yFor = (m: number) => SURFACE_Y + m * PX_PER_M;

function rng(seed: number) { let a = seed; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

interface Creature { id: number; m: number; x: number; kind: 'fish' | 'jelly' | 'angler' | 'squid' | 'crab'; dur: number; delay: number; flip: boolean; }
function makeCreatures(): Creature[] {
  const r = rng(7); const out: Creature[] = [];
  for (let i = 0; i < 90; i++) {
    const m = 20 + r() * 6900;
    const kind: Creature['kind'] = m < 800 ? (r() < 0.8 ? 'fish' : 'jelly') : m < 3000 ? (r() < 0.45 ? 'jelly' : r() < 0.6 ? 'squid' : 'fish') : m < 6200 ? (r() < 0.5 ? 'angler' : r() < 0.5 ? 'jelly' : 'squid') : r() < 0.6 ? 'angler' : 'crab';
    out.push({ id: i, m, x: r() * 100, kind, dur: 18 + r() * 30, delay: -r() * 40, flip: r() < 0.5 });
  }
  return out.sort((a, b) => a.m - b.m);
}
const CREATURES = makeCreatures();

const BG = `linear-gradient(to bottom,
  #7ec4f0 0px, #bfe4fb ${SURFACE_Y - 120}px, #8fd0f2 ${SURFACE_Y}px,
  #1d6fa8 ${yFor(0) + 30}px, #0f4d86 ${yFor(200)}px, #0a2f5e ${yFor(1000)}px, #061a3a ${yFor(3000)}px, #030d22 ${yFor(6000)}px, #010510 ${yFor(7000)}px, #000 100%)`;

export interface WorldProps { depth: number; sinking?: boolean; travelMs?: number; hideDiver?: boolean; party?: boolean }
/** Travel time of the camera for a given dive (metres): longer dives take longer, always between 0.9 s and 3.6 s. */
export const travelFor = (meters: number) => Math.round(Math.min(3600, Math.max(900, 800 + meters * 2.6)));

export const World = React.memo(({ depth, sinking, travelMs = 900, hideDiver }: WorldProps) => {
  const { lang, settings } = useApp();
  const camera = Math.max(0, yFor(depth) - DIVER_Y);       // diver stays ~210px below the top of the screen
  const zone = zoneForDepth(depth);
  const dark = Math.min(0.78, depth / 7000 * 0.9);
  const rays = Math.max(0, 1 - depth / 450) * 0.55;
  const bubbles = useMemo(() => { const r = rng(3); return Array.from({ length: 16 }, (_, i) => ({ i, x: r() * 100, s: 4 + r() * 8, d: 7 + r() * 9, dl: -r() * 14 })); }, []);
  const streaks = useMemo(() => { const r = rng(11); return Array.from({ length: 18 }, (_, i) => ({ i, x: 4 + r() * 92, h: 50 + r() * 110, d: 0.35 + r() * 0.35, dl: -r() * 0.7, o: 0.18 + r() * 0.3 })); }, []);
  const trail = useMemo(() => { const r = rng(5); return Array.from({ length: 12 }, (_, i) => ({ i, x: (r() - 0.5) * 34, s: 4 + r() * 7, d: 0.7 + r() * 0.7, dl: -r() * 1.4 })); }, []);
  const rm = settings.reducedMotion;
  const ms = rm ? 0 : travelMs;
  return (
    <div className={`world ${sinking && !rm ? 'is-sinking' : ''}`} aria-hidden="true" data-zone={zone.id} style={{ ['--travel' as any]: `${ms}ms` }}>
      <div className="world-inner" style={{ height: WORLD_H, background: BG, transform: `translate3d(0, ${-camera}px, 0)`, transition: rm ? 'none' : `transform ${ms}ms cubic-bezier(.55,.05,.2,1)` }}>
        <div className="sun" style={{ top: SURFACE_Y - 250 }} />
        {[0.08, 0.35, 0.62, 0.85].map((x, i) => <div key={i} className="cloud" style={{ left: `${x * 100}%`, top: SURFACE_Y - 300 + i * 38, animationDuration: `${70 + i * 25}s`, transform: `scale(${1 + (i % 2) * 0.5})` }} />)}
        <div className="boat" style={{ top: SURFACE_Y - 54 }}><Boat scale={4} /></div>
        <div className="waterline" style={{ top: SURFACE_Y - 2 }} />
        {Array.from({ length: 70 }, (_, i) => <div key={i} className="tick" style={{ top: yFor(i * 100) }}><span>{i * 100 > 0 && i % 5 === 0 ? `${(i * 100).toLocaleString(lang === 'de' ? 'de-DE' : 'en-US')}m` : ''}</span></div>)}
        {LANDMARKS.map(l => <div key={l.m} className="landmark" style={{ top: yFor(l.m) }}>── {lang === 'de' ? l.de : l.en}</div>)}
        {ZONES.map(z => <div key={z.id} className="zone-label" style={{ top: yFor(z.from) + 14 }}>{(lang === 'de' ? z.de : z.en).toUpperCase()}</div>)}
        {CREATURES.map(c => (
          <div key={c.id} className={`creature ${rm ? '' : 'swim'}`} style={{ top: yFor(c.m), left: `${c.x}%`, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s`, animationDirection: c.flip ? 'reverse' : 'normal' }}>
            {c.kind === 'fish' && <Fish scale={4} flip={c.flip} color={c.m < 300 ? '#0b2f55' : '#07142a'} />}
            {c.kind === 'jelly' && <Jelly scale={5} color={c.m > 1500 ? '#9b7bff' : '#7be8ff'} className="glow" />}
            {c.kind === 'angler' && <Angler scale={5} flip={c.flip} />}
            {c.kind === 'squid' && <Squid scale={5} color={c.m > 3500 ? '#6e2b8c' : '#7a2f5e'} />}
            {c.kind === 'crab' && <Crab scale={5} />}
          </div>
        ))}
        {Array.from({ length: 28 }, (_, i) => { const r = rng(i + 99); const m = 3000 + r() * 4000; return <div key={`k${i}`} className="kelp" style={{ top: yFor(m), left: `${r() * 100}%` }}><Kelp scale={5} color={m > 5500 ? '#0a2a2e' : '#0b3a3a'} flip={r() > 0.5} /></div>; })}
        <div className="floor" style={{ top: yFor(7000) }} />
      </div>
      <div className="rays" style={{ opacity: rays }} />
      {!rm && <div className="snow snow-a" /> }
      {!rm && <div className="snow snow-b" /> }
      {!hideDiver && (
        <div className={`diver ${sinking && !rm ? 'diving' : ''}`} style={{ top: DIVER_Y - 18 }}>
          <div className="krill-wrap"><Krill scale={5} className={rm || sinking ? '' : 'bob'} /></div>
          {!rm && <div className="trail">{trail.map(b => <i key={b.i} style={{ left: `calc(50% + ${b.x}px)`, width: b.s, height: b.s, animationDuration: `${b.d}s`, animationDelay: `${b.dl}s` }} />)}</div>}
        </div>
      )}
      {!rm && <div className="streaks">{streaks.map(l => <i key={l.i} style={{ left: `${l.x}%`, height: l.h, opacity: l.o, animationDuration: `${l.d}s`, animationDelay: `${l.dl}s` }} />)}</div>}
      <div className="darkness" style={{ opacity: dark, transition: rm ? 'none' : `opacity ${ms || 600}ms ease` }} />
      <div className="lantern" style={{ opacity: Math.min(1, Math.max(0, (depth - 600) / 1500)) }} />
      {!rm && <div className="bubbles">{bubbles.map(b => <i key={b.i} style={{ left: `${b.x}%`, width: b.s, height: b.s, animationDuration: `${b.d}s`, animationDelay: `${b.dl}s` }} />)}</div>}
      <div className="ruler"><div className="you" style={{ top: DIVER_Y + 10 }}>YOU</div></div>
      <div className="scan" />
    </div>
  );
});
