import React, { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { IS_LOCAL, getSession } from '../api';
import { useApp } from '../store';
import { Corner } from '../components/Chrome';
import { World } from '../components/World';
import { Puffer } from '../sprites';
import { sfx } from '../audio';

interface RoomState { code: string; host: string; visibility: string; phase: 'lobby' | 'playing' | 'over'; holder: string | null; round: number; winner: string | null; lives: number; prompt: string | null; usedCount: number; log: string[]; players: { id: string; name: string; lives: number; alive: boolean; connected: boolean }[]; }
const ERR: Record<string, { en: string; de: string }> = {
  not_valid: { en: 'not in the answer set', de: 'nicht in der Antwortliste' }, already_used: { en: 'already used this round', de: 'in dieser Runde schon benutzt' },
  not_your_turn: { en: 'not your turn', de: 'du bist nicht dran' }, too_late: { en: 'too late', de: 'zu spät' }, need_two: { en: 'need at least 2 players', de: 'mindestens 2 Spieler nötig' },
  not_found: { en: 'room not found', de: 'Raum nicht gefunden' }, in_progress: { en: 'game already running', de: 'Spiel läuft schon' }, full: { en: 'room is full', de: 'Raum ist voll' },
};

export function Party() {
  const { t, lang, navigate, session } = useApp();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [rooms, setRooms] = useState<{ code: string; host: string; players: number }[]>([]);
  const [code, setCode] = useState(''), [text, setText] = useState(''), [msg, setMsg] = useState(''), [boom, setBoom] = useState(false), [connected, setConnected] = useState(false);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const input = useRef<HTMLInputElement>(null);
  const me = session?.playerId;

  useEffect(() => {
    if (IS_LOCAL) return;
    const s = io({ path: '/socket.io', auth: { token: getSession()?.token, lang }, transports: ['websocket', 'polling'] });
    s.on('connect', () => { setConnected(true); s.emit('party:rooms', null, setRooms); });
    s.on('disconnect', () => setConnected(false));
    s.on('party:state', (r: RoomState) => setRoom(r));
    s.on('party:left', () => { setRoom(null); s.emit('party:rooms', null, setRooms); });
    s.on('party:pop', () => { sfx.pop(); setBoom(true); setTimeout(() => setBoom(false), 800); });
    s.on('party:pass', () => sfx.pass());
    setSocket(s);
    const poll = setInterval(() => s.emit('party:rooms', null, setRooms), 5000);
    return () => { clearInterval(poll); s.close(); };
  }, [lang]);

  const flash = useCallback((e?: string) => { if (!e) return; setMsg(ERR[e]?.[lang] ?? e); setTimeout(() => setMsg(''), 2200); }, [lang]);
  const create = () => socket?.emit('party:create', { visibility }, (r: any) => flash(r?.error));
  const join = (c: string) => socket?.emit('party:join', { code: c }, (r: any) => flash(r?.error));
  const answer = (e: React.FormEvent) => { e.preventDefault(); const v = text.trim(); if (!v) return; socket?.emit('party:answer', { text: v }, (r: any) => { if (r?.error) { flash(r.error); sfx.miss(); } else { setText(''); } }); };
  const isHolder = !!room && room.holder === me && room.phase === 'playing';
  useEffect(() => { if (isHolder) input.current?.focus(); }, [isHolder, room?.holder]);
  const holder = room?.players.find(p => p.id === room.holder);
  const winner = room?.players.find(p => p.id === room.winner);

  return (
    <>
      <World depth={150} hideDiver /><Corner />
      <main className="screen"><div className="col" style={{ paddingTop: 64 }}>
        <h1 className="title" style={{ fontSize: 'clamp(20px,6vw,30px)', animation: 'none' }}>{t('party')}</h1>
        <p className="sub" style={{ color: '#9fd6ff' }}>{lang === 'de' ? 'Gib den Kugelfisch weiter, bevor er platzt. Wer zuletzt übrig bleibt, gewinnt.' : 'Pass the puffer before it pops. Last one floating wins.'}</p>
        {IS_LOCAL && <div className="panel" role="note">{lang === 'de' ? 'Puffer-Party braucht den Tiefgang-Server (Mehrspieler in Echtzeit). In dieser Offline-HTML-Datei ist sie nicht enthalten – starte `npm start` oder nutze die Server-Version.' : 'Puffer Party needs the Tiefgang server (realtime multiplayer). It is not part of this offline HTML file — run `npm start` or use the server version.'}</div>}
        {!IS_LOCAL && !connected && <div className="panel dim">{t('loading')}</div>}
        {!IS_LOCAL && !room && connected && (
          <>
            <div className="panel"><h2>{t('host')}</h2>
              <div className="row wrap"><button className={`btn small ${visibility === 'public' ? 'glow-b' : ''}`} aria-pressed={visibility === 'public'} onClick={() => setVisibility('public')}>{t('publicRoom')}</button><button className="btn small" aria-pressed={visibility === 'private'} onClick={() => setVisibility('private')} style={visibility === 'private' ? { borderColor: 'var(--line)' } : undefined}>{t('privateRoom')}</button></div>
              <button className="btn primary" style={{ width: '100%', marginTop: 10 }} onClick={create}>{t('host')}</button></div>
            <div className="panel"><h2>{t('joinCode')}</h2><div className="row"><input className="field" value={code} maxLength={4} placeholder="ABCD" aria-label={t('roomCode')} onChange={e => setCode(e.target.value.toUpperCase())} /><button className="btn small" onClick={() => join(code)}>{t('join')}</button></div></div>
            <div className="panel"><h2>{t('publicRooms')}</h2>{rooms.length ? rooms.map(r => <div className="chapter" key={r.code}><span>{r.host} · {r.players}/10 · <span className="faint">{r.code}</span></span><button className="btn small" onClick={() => join(r.code)}>{t('join')}</button></div>) : <div className="dim">{t('noRooms')}</div>}</div>
          </>
        )}
        {room && (
          <>
            <div className="panel row spread"><span className="pixel">{t('roomCode')} <b style={{ color: 'var(--gold)', fontSize: 16 }}>{room.code}</b></span><button className="btn small" onClick={() => socket?.emit('party:leave')}>{t('leave')}</button></div>
            {room.phase === 'playing' && (
              <div className="panel glow-b" style={{ textAlign: 'center' }}>
                <div className="pixel faint">{lang === 'de' ? 'KATEGORIE' : 'CATEGORY'}</div>
                <div style={{ fontSize: 32 }}>{room.prompt}</div>
                <div className="puffer-stage"><div className={`puffer-wrap ${isHolder ? 'hot' : ''}`}><Puffer scale={isHolder ? 9 : 7} mad={isHolder} /></div></div>
                {isHolder ? (
                  <form className="answer-form" onSubmit={answer}><input ref={input} value={text} onChange={e => setText(e.target.value)} placeholder={t('typeHere')} autoComplete="off" autoCapitalize="off" spellCheck={false} aria-label={room.prompt ?? ''} /><button className="btn" type="submit">{t('passIt')}</button></form>
                ) : <div className="dim">{t('waiting')} <b style={{ color: 'var(--gold)', fontWeight: 400 }}>{holder?.name}</b>…</div>}
                {isHolder && <div className="ok" style={{ marginTop: 6 }}>{t('yourTurn')}</div>}
              </div>
            )}
            {room.phase === 'over' && <div className="panel glow-b" style={{ textAlign: 'center' }}><div className="big-depth" style={{ fontSize: 22 }}>{winner ? `${winner.name} ${t('wins')}` : '—'}</div>{room.host === me && <button className="btn primary" onClick={() => socket?.emit('party:rematch')}>{t('rematch')}</button>}</div>}
            {room.phase === 'lobby' && <div className="panel"><h2>{t('lobby')}</h2>{room.host === me ? <button className="btn primary" disabled={room.players.length < 2} onClick={() => socket?.emit('party:start', null, (r: any) => flash(r?.error))}>{t('startParty')}</button> : <div className="dim">…</div>}{room.players.length < 2 && <div className="faint">{t('needTwo')}</div>}</div>}
            <div className="players" role="list">{room.players.map(p => <div role="listitem" key={p.id} className={`pl ${p.id === room.holder ? 'holder' : ''} ${!p.alive ? 'out' : ''} ${p.id === me ? 'me' : ''}`}><b style={{ fontWeight: 400 }}>{p.name}</b><small>{'♥'.repeat(Math.max(0, p.lives))}{p.connected ? '' : ' ⚠'}</small></div>)}</div>
            <div className="log">{room.log.map((l, i) => <div key={i}>{l}</div>)}</div>
          </>
        )}
        {msg && <div className="toast" role="alert">{msg}</div>}
        <button className="btn small" onClick={() => navigate('/')}>{t('home')}</button>
      </div></main>
      {boom && <div className="explode" aria-hidden>{t('popped')}</div>}
    </>
  );
}
