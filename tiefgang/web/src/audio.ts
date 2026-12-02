// Synthesized, original sound design (WebAudio). No samples, no copyrighted material.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let drone: { stop: () => void } | null = null;
export const audioState = { sound: true, music: false, volume: 0.6 };

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) { const C = window.AudioContext ?? (window as any).webkitAudioContext; if (!C) return null; ctx = new C(); master = ctx.createGain(); master.connect(ctx.destination); }
  if (ctx.state === 'suspended') void ctx.resume();
  if (master) master.gain.value = audioState.volume;
  return ctx;
}
function tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.12, delay = 0, slideTo?: number) {
  if (!audioState.sound) return; const c = ac(); if (!c || !master) return;
  const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  click: () => tone(520, 0.05, 'square', 0.07),
  tick: () => tone(880, 0.04, 'square', 0.05),
  submit: () => { tone(330, 0.06, 'square', 0.08); tone(440, 0.08, 'square', 0.08, 0.06); },
  miss: () => tone(160, 0.28, 'sawtooth', 0.1, 0, 70),
  timeout: () => { tone(220, 0.2, 'sawtooth', 0.1, 0, 110); tone(110, 0.3, 'sawtooth', 0.1, 0.18, 55); },
  descend: () => tone(400, 0.5, 'sine', 0.09, 0, 120),
  /** tierIndex 1..6 plays an ever longer rising arpeggio; the top tier gets a shimmer. */
  tier: (tierIndex: number) => { const base = 392; const steps = [0, 4, 7, 12, 16, 19, 24, 28]; for (let i = 0; i < Math.min(tierIndex + 1, 8); i++) tone(base * 2 ** (steps[i] / 12), 0.14 + i * 0.02, i > 4 ? 'triangle' : 'square', 0.09, i * 0.07); if (tierIndex >= 6) for (let i = 0; i < 6; i++) tone(1568 + i * 220, 0.18, 'sine', 0.05, 0.45 + i * 0.05); },
  /** Underwater whoosh while diving: filtered noise sweeping down + a few bubble blips; longer for deeper dives. */
  sink: (ms: number) => {
    if (!audioState.sound) return; const c = ac(); if (!c || !master) return;
    const dur = Math.max(0.6, ms / 1000), t = c.currentTime;
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource(); src.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(180, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t);
    for (let i = 0; i < Math.min(8, 2 + Math.round(dur * 2)); i++) tone(500 + Math.random() * 700, 0.06, 'sine', 0.05, Math.random() * dur * 0.9, 1500);
  },
  zone: () => { tone(220, 0.5, 'sine', 0.09, 0, 330); tone(330, 0.7, 'triangle', 0.06, 0.15, 220); },
  pass: () => tone(600, 0.1, 'triangle', 0.1, 0, 900),
  pop: () => { tone(120, 0.35, 'sawtooth', 0.18, 0, 30); tone(900, 0.12, 'square', 0.1, 0, 100); },
  fuse: () => tone(1400, 0.03, 'square', 0.04),
};
export function setMusic(on: boolean) {
  audioState.music = on;
  if (!on) { drone?.stop(); drone = null; return; }
  const c = ac(); if (!c || !master || drone) return;
  const g = c.createGain(); g.gain.value = 0.05; g.connect(master);
  const oscs = [55, 82.4, 110.6].map((f, i) => { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const l = c.createOscillator(); l.frequency.value = 0.05 + i * 0.03; const lg = c.createGain(); lg.gain.value = 1.2; l.connect(lg); lg.connect(o.frequency); o.connect(g); o.start(); l.start(); return [o, l]; }).flat();
  drone = { stop: () => { try { oscs.forEach(o => o.stop()); g.disconnect(); } catch { /* already stopped */ } } };
}
export const unlockAudio = () => { ac(); };
