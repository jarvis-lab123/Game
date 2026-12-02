// Puffer Party: server-authoritative multiplayer hot-potato (Socket.IO).
// Rules CONFIRMED from the reference FAQ: hidden random fuse 10-30 s, shared countdown, pass keeps remaining time,
// less than 8 s left resets to 8 s, new random fuse after every pop. Lives/answer rules are our own (ASSUMED).
import type { Server as HttpServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { Server, type Socket } from 'socket.io';
import { get } from './db';
import { allQuestions, evaluate, getQuestion, promptText, randomQuestion } from './engine';
import { normalize } from '../shared/match';
import type { Lang } from '../shared/types';

export const FUSE_MIN_MS = 10_000, FUSE_MAX_MS = 30_000, FUSE_FLOOR_MS = 8_000, LIVES = 2, MAX_PLAYERS = 10, RECONNECT_GRACE_MS = 30_000;

interface P { id: string; name: string; lives: number; alive: boolean; socketId: string | null; lang: Lang; goneTimer?: NodeJS.Timeout; }
interface Room {
  code: string; host: string; visibility: 'public' | 'private'; players: P[]; phase: 'lobby' | 'playing' | 'over';
  holder: string | null; questionId: string | null; used: Set<string>; deadline: number; timer?: NodeJS.Timeout; round: number; winner: string | null; log: string[];
}
const rooms = new Map<string, Room>();

/** Pure helpers (exported for tests) */
export const randomFuse = (rnd = Math.random) => FUSE_MIN_MS + Math.floor(rnd() * (FUSE_MAX_MS - FUSE_MIN_MS + 1));
export const passDeadline = (deadline: number, t: number) => t + Math.max(deadline - t, FUSE_FLOOR_MS);

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const newCode = () => { let c = ''; do { c = randomBytes(3).toString('hex').slice(0, 4).toUpperCase().replace(/[01OI]/g, 'X'); } while (rooms.has(c)); return c; };

export function attachParty(http: HttpServer, path = '/socket.io') {
  const io = new Server(http, { path, cors: { origin: true } });

  const publicState = (r: Room, lang: Lang) => ({
    code: r.code, host: r.host, visibility: r.visibility, phase: r.phase, holder: r.holder, round: r.round, winner: r.winner, lives: LIVES,
    prompt: r.questionId ? promptText(getQuestion(r.questionId)!.def, lang) : null, usedCount: r.used.size, log: r.log.slice(-6),
    players: r.players.map(p => ({ id: p.id, name: p.name, lives: p.lives, alive: p.alive, connected: !!p.socketId })), serverNow: Date.now(),
  });
  const broadcast = (r: Room) => { for (const p of r.players) if (p.socketId) io.to(p.socketId).emit('party:state', publicState(r, p.lang)); };
  const log = (r: Room, s: string) => { r.log.push(s); if (r.log.length > 30) r.log.shift(); };
  const alive = (r: Room) => r.players.filter(p => p.alive);
  const nextAlive = (r: Room, fromId: string | null, requireConnected = true) => {
    const list = r.players; const start = Math.max(0, list.findIndex(p => p.id === fromId));
    for (let i = 1; i <= list.length; i++) { const p = list[(start + i) % list.length]; if (p.alive && (!requireConnected || p.socketId)) return p; }
    return null;
  };

  function newRound(r: Room, holder: P) {
    r.round++; r.questionId = randomQuestion().id; r.used = new Set(); r.holder = holder.id;
    r.deadline = Date.now() + randomFuse(); arm(r);
  }
  function arm(r: Room) { clearTimeout(r.timer); r.timer = setTimeout(() => pop(r), Math.max(0, r.deadline - Date.now())); }
  function finishIfOver(r: Room): boolean {
    const a = alive(r);
    if (a.length <= 1) { r.phase = 'over'; r.winner = a[0]?.id ?? null; r.holder = null; clearTimeout(r.timer); log(r, a[0] ? `${a[0].name} wins` : 'nobody left'); broadcast(r); return true; }
    return false;
  }
  function pop(r: Room) {
    if (r.phase !== 'playing' || !r.holder) return;
    const p = r.players.find(x => x.id === r.holder)!;
    p.lives--; if (p.lives <= 0) p.alive = false;
    log(r, `${p.name} popped${p.alive ? '' : ' — out'}`);
    io.to(r.code).emit('party:pop', { playerId: p.id, out: !p.alive });
    if (finishIfOver(r)) return;
    const next = nextAlive(r, p.id) ?? nextAlive(r, p.id, false)!;
    newRound(r, next); broadcast(r);
  }
  const leave = (r: Room, p: P, hard: boolean) => {
    if (hard) r.players = r.players.filter(x => x.id !== p.id);
    else { p.socketId = null; }
    if (r.phase === 'playing' && r.holder === p.id) {
      p.alive = hard ? false : p.alive;
      const next = nextAlive(r, p.id);
      if (!next || next.id === p.id) { if (!finishIfOver(r) && !next) { r.phase = 'over'; broadcast(r); } return; }
      r.holder = next.id; log(r, `${p.name} left — puffer passed to ${next.name}`);
    }
    if (hard && r.host === p.id) { const h = r.players.find(x => x.socketId); if (h) r.host = h.id; }
    if (!r.players.some(x => x.socketId)) { clearTimeout(r.timer); rooms.delete(r.code); return; }
    if (r.phase === 'playing') finishIfOver(r);
    broadcast(r);
  };

  io.use((socket, next) => {
    const token = String(socket.handshake.auth?.token ?? '');
    const p = token && get('SELECT id, name FROM players WHERE token_hash = ?', sha(token));
    if (!p) return next(new Error('unauthorized'));
    (socket.data as any).player = p; (socket.data as any).lang = socket.handshake.auth?.lang === 'de' ? 'de' : 'en'; next();
  });

  io.on('connection', (socket: Socket) => {
    const me = (socket.data as any).player as { id: string; name: string };
    const lang = (socket.data as any).lang as Lang;
    let current: Room | null = null;

    const attach = (r: Room, p: P) => { clearTimeout(p.goneTimer); p.socketId = socket.id; p.lang = lang; current = r; socket.join(r.code); };
    // reconnect: if this player is already in a room, rejoin it automatically
    for (const r of rooms.values()) { const p = r.players.find(x => x.id === me.id); if (p && r.phase !== 'over') { attach(r, p); broadcast(r); break; } }

    socket.on('party:rooms', (_: unknown, ack?: Function) => {
      ack?.([...rooms.values()].filter(r => r.visibility === 'public' && r.phase === 'lobby' && r.players.length < MAX_PLAYERS)
        .map(r => ({ code: r.code, host: r.players.find(p => p.id === r.host)?.name, players: r.players.length })));
    });
    socket.on('party:create', (b: { visibility?: string }, ack?: Function) => {
      if (current) return ack?.({ error: 'already_in_room' });
      const r: Room = { code: newCode(), host: me.id, visibility: b?.visibility === 'public' ? 'public' : 'private', players: [], phase: 'lobby', holder: null, questionId: null, used: new Set(), deadline: 0, round: 0, winner: null, log: [] };
      const p: P = { id: me.id, name: me.name, lives: LIVES, alive: true, socketId: socket.id, lang };
      r.players.push(p); rooms.set(r.code, r); attach(r, p); broadcast(r); ack?.({ code: r.code });
    });
    socket.on('party:join', (b: { code?: string }, ack?: Function) => {
      const r = rooms.get(String(b?.code ?? '').trim().toUpperCase());
      if (!r) return ack?.({ error: 'not_found' });
      const existing = r.players.find(p => p.id === me.id);
      if (existing) { attach(r, existing); broadcast(r); return ack?.({ code: r.code }); }
      if (r.phase !== 'lobby') return ack?.({ error: 'in_progress' });
      if (r.players.length >= MAX_PLAYERS) return ack?.({ error: 'full' });
      const p: P = { id: me.id, name: me.name, lives: LIVES, alive: true, socketId: socket.id, lang };
      r.players.push(p); attach(r, p); log(r, `${p.name} joined`); broadcast(r); ack?.({ code: r.code });
    });
    socket.on('party:start', (_: unknown, ack?: Function) => {
      const r = current; if (!r || r.host !== me.id || r.phase !== 'lobby') return ack?.({ error: 'forbidden' });
      if (r.players.length < 2) return ack?.({ error: 'need_two' });
      r.phase = 'playing'; r.winner = null; r.round = 0; for (const p of r.players) { p.lives = LIVES; p.alive = true; }
      newRound(r, r.players[Math.floor(Math.random() * r.players.length)]); log(r, 'the puffer is lit'); broadcast(r); ack?.({ ok: true });
    });
    socket.on('party:answer', (b: { text?: string }, ack?: Function) => {
      const r = current; if (!r || r.phase !== 'playing' || r.holder !== me.id || !r.questionId) return ack?.({ error: 'not_your_turn' });
      if (Date.now() >= r.deadline) return ack?.({ error: 'too_late' });
      const ev = evaluate(r.questionId, String(b?.text ?? ''));
      if (!ev.accepted || !ev.canonical) return ack?.({ error: 'not_valid' });
      const key = normalize(ev.canonical);
      if (r.used.has(key)) return ack?.({ error: 'already_used', canonical: ev.canonical });
      r.used.add(key);
      r.deadline = passDeadline(r.deadline, Date.now()); arm(r);       // shared fuse, minimum 8 s for the next holder
      const next = nextAlive(r, me.id);
      if (!next) return ack?.({ error: 'no_target' });
      r.holder = next.id; log(r, `${me.name}: ${ev.canonical}`);
      io.to(r.code).emit('party:pass', { from: me.id, to: next.id, answer: ev.canonical });
      broadcast(r); ack?.({ ok: true, canonical: ev.canonical });
    });
    socket.on('party:rematch', () => {
      const r = current; if (!r || r.host !== me.id || r.phase !== 'over') return;
      r.phase = 'lobby'; r.players = r.players.filter(p => p.socketId); for (const p of r.players) { p.alive = true; p.lives = LIVES; } r.winner = null; broadcast(r);
    });
    socket.on('party:leave', () => { const r = current; if (!r) return; const p = r.players.find(x => x.id === me.id); socket.leave(r.code); current = null; if (p) leave(r, p, true); socket.emit('party:left'); });
    socket.on('disconnect', () => {
      const r = current; if (!r) return; const p = r.players.find(x => x.id === me.id); if (!p || p.socketId !== socket.id) return;
      leave(r, p, false);
      p.goneTimer = setTimeout(() => { if (!p.socketId && rooms.has(r.code)) { if (r.phase === 'playing') { p.alive = false; if (!finishIfOver(r)) broadcast(r); } else leave(r, p, true); } }, RECONNECT_GRACE_MS);
    });
  });
  return io;
}
export const _rooms = rooms; export const _allQuestions = allQuestions;
