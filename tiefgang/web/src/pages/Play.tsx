import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TIERS, TIER_BY_ID, TIER_ORDER, SECONDS_PER_PROMPT, type TierId } from '@shared/scoring';
import { api, ApiError, clockOffset, type GameView } from '../api';
import { useApp, useServerClock } from '../store';
import { Corner, fmt, useCountUp } from '../components/Chrome';
import { World } from '../components/World';
import { sfx } from '../audio';

const tierColor = (t: string) => `var(--t-${t})`;
const EMOJI: Record<string, string> = { none: '⬛', plankton: '⬜', clever: '🟨', schooler: '🟩', rare: '🟦', deepcut: '🟪', krillion: '🟧' };

export function Play({ id }: { id: string }) {
  const { t, lang, navigate, ready } = useApp();
  const [g, setG] = useState<GameView | null>(null);
  const [offset, setOffset] = useState(0);
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [err, setErr] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const sentRef = useRef<string>('');           // guards against double submit per prompt
  const lastTick = useRef(-1);

  const apply = useCallback((v: GameView) => { setG(v); setOffset(clockOffset(v.serverNow)); }, []);
  useEffect(() => {
    if (!ready) return;
    api<GameView>(`/api/game/${id}`).then(v => { apply(v); if (v.status === 'complete') setShowResults(true); /* opening a finished dive shows its results */ }).catch(e => setErr(e instanceof ApiError && e.status === 404 ? 'not_found' : t('error')));
  }, [id, ready]);

  const now = useServerClock(offset, 100);
  const cur = g?.current ?? null;
  const key = g ? `${g.id}:${g.idx}` : '';

  // arm the first / next prompt when the server says nothing is running
  useEffect(() => { if (g && g.status === 'active' && g.phase === 'idle') api<GameView>(`/api/game/${g.id}/arm`, { method: 'POST', body: {} }).then(apply).catch(() => {}); }, [g?.phase, g?.id]);
  useEffect(() => { setText(''); setPreview(null); sentRef.current = ''; lastTick.current = -1; }, [key]);

  const asking = g?.phase === 'asking' && cur && cur.startsAt && cur.deadline;
  const untilStart = asking ? Math.max(0, Math.ceil((cur!.startsAt! - now) / 1000)) : 0;
  const started = asking && now >= cur!.startsAt!;
  const leftMs = asking ? Math.max(0, cur!.deadline! - now) : 0;
  const leftSec = Math.ceil(leftMs / 1000);

  useEffect(() => { if (started) inputRef.current?.focus(); }, [started, key]);
  useEffect(() => { if (started && leftSec <= 5 && leftSec > 0 && leftSec !== lastTick.current) { lastTick.current = leftSec; sfx.tick(); } }, [leftSec, started]);

  const submit = useCallback(async (auto = false) => {
    if (!g || !cur || busy || sentRef.current === key) return;
    sentRef.current = key; setBusy(true);
    try {
      const v = await api<GameView>(`/api/game/${g.id}/answer`, { method: 'POST', body: { answer: text } });
      const a = v.answers[v.answers.length - 1];
      apply(v); sfx.submit();
      setTimeout(() => { if (a.timedOut) sfx.timeout(); else if (a.points === 0) sfx.miss(); else sfx.tier(TIER_ORDER.indexOf(a.tier as TierId) + 1); }, 220);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.body?.game) apply(e.body.game);
      else if (e instanceof ApiError && e.status === 425) { sentRef.current = ''; }
      else { sentRef.current = ''; setErr(t('error')); }
    } finally { setBusy(false); void auto; }
  }, [g, cur, busy, key, text, apply, t]);
  // when the authoritative deadline passes, the typed text (if any) is submitted automatically
  useEffect(() => { if (started && leftMs <= 0) void submit(true); }, [started, leftMs <= 0]);

  // autocorrect preview (shows only the matched name, never tier or points)
  useEffect(() => {
    if (!started || text.trim().length < 3 || !g) { setPreview(null); return; }
    const h = setTimeout(() => { api<{ correction: string | null }>(`/api/game/${g.id}/preview`, { method: 'POST', body: { answer: text } }).then(r => setPreview(r.correction)).catch(() => setPreview(null)); }, 350);
    return () => clearTimeout(h);
  }, [text, started, g?.id]);

  const next = async () => {
    if (!g) return; sfx.descend();
    if (g.status === 'complete') { setShowResults(true); return; }
    const v = await api<GameView>(`/api/game/${g.id}/next`, { method: 'POST', body: {} }).catch(() => null); if (v) apply(v);
  };

  const depth = useCountUp(g?.depth ?? 0, 1400), score = useCountUp(g?.score ?? 0, 900);
  if (err === 'not_found') return <div className="screen"><div className="col panel"><p>Game not found.</p><button className="btn" onClick={() => navigate('/')}>{t('home')}</button></div></div>;
  if (!g) return <><World depth={0} /><div className="screen"><p className="panel">{t('loading')}</p></div></>;

  if (showResults) return <Results g={g} onHome={() => navigate('/')} />;
  const last = g.answers.find(a => a.idx === g.idx);

  return (
    <>
      <World depth={g.depth} sinking />
      <Corner showStats={{ depth, score }} />
      <div className="hud-top"><div className="dots" aria-label={`${t('prompt')} ${g.idx + 1} ${t('of')} ${g.total}`}>
        {Array.from({ length: g.total }, (_, i) => { const a = g.answers.find(x => x.idx === i); return <i key={i} className={a ? 'done' : i === g.idx ? 'now' : ''} style={a ? { ['--c' as any]: tierColor(a.tier) } : undefined} />; })}
      </div><small>{t('prompt')} {g.idx + 1} {t('of')} {g.total}</small></div>

      <main className="screen play" aria-live="polite">
        <div className="col">
          {!last && (g.phase === 'asking' || g.phase === 'idle') && cur && (
            <div className="panel prompt-card glow-b">
              <div className="n">{t('prompt')} {g.idx + 1} {t('of')} {g.total}</div>
              <h1 className="q" style={{ fontWeight: 400 }}>{cur.prompt}</h1>
              {!started ? (
                <><div className="dim">{t('sinkHint')}</div><div className="timer" role="timer">{untilStart || '…'}</div><div className="faint">{t('clockIn')} {untilStart}</div></>
              ) : (
                <>
                  <div className={`timer ${leftSec <= 5 ? 'low' : ''}`} role="timer" aria-label={`${leftSec}s`}>{leftSec}</div>
                  <div className={`timerbar ${leftSec <= 5 ? 'low' : ''}`}><i style={{ width: `${(leftMs / (SECONDS_PER_PROMPT * 1000)) * 100}%` }} /></div>
                  <form className="answer-form" style={{ marginTop: 12 }} onSubmit={e => { e.preventDefault(); void submit(); }}>
                    <input ref={inputRef} value={text} maxLength={256} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder={t('typeHere')} aria-label={cur.prompt} onChange={e => setText(e.target.value)} disabled={busy} />
                    <button className="btn" type="submit" disabled={busy || !text.trim()}>{t('submit')}</button>
                  </form>
                  <div className="preview" aria-live="polite">{preview && `↳ ${t('didYouMean')} “${preview}”`}</div>
                </>
              )}
            </div>
          )}
          {last && cur && (
            <div className={`reveal ${last.tier === 'krillion' ? 'krillion' : ''}`} style={{ ['--c' as any]: tierColor(last.tier) }}>
              <div className="tier">{last.timedOut ? t('timeUp') : (lang === 'de' ? TIER_BY_ID[last.tier as TierId].de : TIER_BY_ID[last.tier as TierId].en)}</div>
              <div className="ans">{last.timedOut ? '' : `“${last.canonical && last.corrected ? last.canonical : last.raw}”`}</div>
              <div className="gain">{last.points > 0 ? <>+<b>{last.points}</b> {t('pts')} · {t('sink')} {last.points * 10}m</> : t('stay')}</div>
              <div className="blurb">{last.blurb}</div>
              <div className="ladder panel" style={{ marginTop: 14 }}>
                {TIERS.filter(x => x.id !== 'none').map(x => <div key={x.id} className={x.id === last.tier ? 'on' : ''} style={{ ['--c' as any]: tierColor(x.id) }}>{lang === 'de' ? x.de : x.en} · {x.points}</div>)}
              </div>
              <button className="btn primary" style={{ marginTop: 18, width: '100%' }} onClick={next}>{g.status === 'complete' ? t('results') : t('descend')}</button>
            </div>
          )}
        </div>
      </main>
    </>
  );
}

function Results({ g, onHome }: { g: GameView; onHome: () => void }) {
  const { t, lang, navigate } = useApp();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const depth = useCountUp(g.depth, 1800);
  const [isAccount, setIsAccount] = useState(true);
  useEffect(() => { api<{ username: string | null }>('/api/player/profile').then(r => setIsAccount(!!r.username)).catch(() => {}); }, []);
  const title = g.mode === 'daily' ? `Tiefgang · ${g.date}` : g.mode === 'archive' ? `Tiefgang · ${g.date}` : g.mode === 'unlimited' ? `Tiefgang ∞ #${g.ref}` : `Tiefgang · ${g.ref}`;
  const shareText = `${title}\n${g.score} ${t('pts')} · ${fmt(g.depth, lang)}m\n${g.answers.map(a => EMOJI[a.tier]).join('')}`;
  const again = async () => {
    setBusy(true);
    try {
      if (g.mode === 'unlimited') { const v = await api<GameView>('/api/unlimited/start', { method: 'POST', body: {} }); navigate(`/play/${v.id}`); }
      else if (g.mode === 'pack') { const [p, c] = g.ref.split(':'); navigate(`/packs/${p}?done=${c}`); }
      else if (g.mode === 'archive') navigate('/archive');
    } finally { setBusy(false); }
  };
  return (
    <>
      <World depth={g.depth} />
      <Corner />
      <main className="screen" style={{ justifyContent: 'flex-start', paddingTop: 70 }}>
        <div className="col panel glow-b" style={{ background: 'rgba(5,16,32,.94)' }}>
          <p className="tag" style={{ color: 'var(--accent)' }}>{t('diveComplete')}</p>
          <div className="dim" style={{ textAlign: 'center' }}>{t('reached')}</div>
          <div className="big-depth">{fmt(depth, lang)}m</div>
          <div style={{ textAlign: 'center', fontSize: 30, color: 'var(--accent-2)' }}>{g.score} {t('pts')} <span className="faint">/ {g.total * 100}</span></div>
          <div>
            {g.answers.map(a => (
              <div className="results-row" key={a.idx} style={{ ['--c' as any]: tierColor(a.tier) }}>
                <span>{EMOJI[a.tier]}</span>
                <span><span className="dim">{a.prompt}</span><br />{a.timedOut ? '—' : <>“{a.canonical ?? a.raw}”</>} <span className="tg">{a.timedOut ? t('timeUp') : (lang === 'de' ? TIER_BY_ID[a.tier as TierId].de : TIER_BY_ID[a.tier as TierId].en)}</span></span>
                <b style={{ fontWeight: 400, color: 'var(--c)' }}>+{a.points}</b>
              </div>
            ))}
          </div>
          <button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(shareText); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked */ } }}>{copied ? t('copied') : t('share')}</button>
          {(g.mode === 'unlimited' || g.mode === 'pack' || g.mode === 'archive') && <button className="btn primary" disabled={busy} onClick={again}>{g.mode === 'unlimited' ? t('nextDive') : g.mode === 'pack' ? t('packs') : t('archive')}</button>}
          {!isAccount && <button className="btn" style={{ borderColor: 'var(--gold)', color: 'var(--gold)' }} onClick={() => navigate('/account')}>{t('saveProgress')}</button>}
          <button className="btn" onClick={onHome}>{t('home')}</button>
        </div>
      </main>
    </>
  );
}
