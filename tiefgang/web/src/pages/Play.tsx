import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TIERS, TIER_BY_ID, TIER_ORDER, SECONDS_PER_PROMPT, type TierId } from '@shared/scoring';
import { api, ApiError, clockOffset, type AnswerResponse, type GameView, type Miss } from '../api';
import { useApp, useServerClock } from '../store';
import { Corner, fmt, useCountUp } from '../components/Chrome';
import { World, travelFor } from '../components/World';
import { zoneForDepth, type Zone } from '@shared/depth';
import { sfx } from '../audio';

const tierColor = (t: string) => `var(--t-${t})`;
const BURST_N: Record<string, number> = { none: 0, plankton: 6, clever: 9, schooler: 13, rare: 18, deepcut: 26, krillion: 44 };
/** Particle burst behind the tier name; more and farther-flying particles for rarer answers. */
function Burst({ tier }: { tier: string }) {
  const n = BURST_N[tier] ?? 0; const spread = 0.8 + (BURST_N[tier] ?? 0) / 30;
  if (!n) return null;
  return (
    <div className="burst" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => { const r = (k: number) => { const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
        return <i key={i} style={{ ['--a' as any]: `${(360 / n) * i + r(1) * 14}deg`, ['--d' as any]: `${(70 + r(2) * 120) * spread}px`, ['--s' as any]: `${4 + Math.round(r(3) * 6)}px`, ['--t' as any]: `${0.55 + r(4) * 0.7}s`, ['--c' as any]: tierColor(tier) }} />; })}
    </div>
  );
}
const EMOJI: Record<string, string> = { none: '⬛', plankton: '⬜', clever: '🟨', schooler: '🟩', rare: '🟦', deepcut: '🟪', krillion: '🟧' };

export function Play({ id }: { id: string }) {
  const { t, lang, navigate, ready } = useApp();
  const [g, setG] = useState<GameView | null>(null);
  const [offset, setOffset] = useState(0);
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<{ correction: string | null; suggestions: string[] } | null>(null);
  const [miss, setMiss] = useState<Miss | null>(null);
  const [wrongKey, setWrongKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [err, setErr] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // the camera lags behind the answer on purpose: the reveal pops first, then the diver sinks
  const shown = useRef<number | null>(null);
  const [worldDepth, setWorldDepth] = useState(0);
  const [travel, setTravel] = useState(900);
  const [sinking, setSinking] = useState(false);
  const [banner, setBanner] = useState<Zone | null>(null);
  const [fx, setFx] = useState(0);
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
  useEffect(() => { setText(''); setPreview(null); setMiss(null); sentRef.current = ''; lastTick.current = -1; }, [key]);

  const asking = g?.phase === 'asking' && cur && cur.startsAt && cur.deadline;
  const untilStart = asking ? Math.max(0, Math.ceil((cur!.startsAt! - now) / 1000)) : 0;
  const started = asking && now >= cur!.startsAt!;
  const leftMs = asking ? Math.max(0, cur!.deadline! - now) : 0;
  const leftSec = Math.ceil(leftMs / 1000);

  useEffect(() => { if (started) inputRef.current?.focus(); }, [started, key]);
  useEffect(() => { if (started && leftSec <= 5 && leftSec > 0 && leftSec !== lastTick.current) { lastTick.current = leftSec; sfx.tick(); } }, [leftSec, started]);

  const submit = useCallback(async (auto = false) => {
    if (!g || !cur || busy || sentRef.current === key) return;
    if (!text.trim() && !auto) return;
    sentRef.current = key; setBusy(true);
    if (preview?.correction && !auto) setText(preview.correction);      // visible autocorrect: the field is replaced right away
    try {
      const v = await api<AnswerResponse>(`/api/game/${g.id}/answer`, { method: 'POST', body: { answer: text } });
      apply(v);
      if (v.miss) {                                                       // not found = WRONG, same prompt, try again
        sentRef.current = ''; setMiss(v.miss); setWrongKey(k => k + 1); sfx.miss();
        setTimeout(() => { inputRef.current?.focus(); inputRef.current?.select(); }, 30);
        return;
      }
      const a = v.answers[v.answers.length - 1];
      sfx.submit();
      setTimeout(() => { if (a.timedOut) sfx.timeout(); else if (a.points === 0) sfx.miss(); else sfx.tier(TIER_ORDER.indexOf(a.tier as TierId) + 1); }, 220);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.body?.game) apply(e.body.game);
      else if (e instanceof ApiError && e.status === 425) { sentRef.current = ''; }
      else { sentRef.current = ''; setErr(t('error')); }
    } finally { setBusy(false); }
  }, [g, cur, busy, key, text, preview, apply, t]);
  // when the authoritative deadline passes, the typed text (if any) is submitted automatically (final)
  useEffect(() => { if (started && leftMs <= 0) void submit(true); }, [started, leftMs <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // autocorrect: the name the input will be corrected to, or "did you mean" chips (never tiers or points)
  useEffect(() => {
    if (!started || text.trim().length < 3 || !g) { setPreview(null); return; }
    const h = setTimeout(() => { api<{ correction: string | null; suggestions?: string[] }>(`/api/game/${g.id}/preview`, { method: 'POST', body: { answer: text } }).then(r => setPreview({ correction: r.correction, suggestions: r.suggestions ?? [] })).catch(() => setPreview(null)); }, 250);
    return () => clearTimeout(h);
  }, [text, started, g?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const take = (s: string) => { setText(s); setMiss(null); setPreview(null); inputRef.current?.focus(); };

  const next = async () => {
    if (!g) return; sfx.descend();
    if (g.status === 'complete') { setShowResults(true); return; }
    const v = await api<GameView>(`/api/game/${g.id}/next`, { method: 'POST', body: {} }).catch(() => null); if (v) apply(v);
  };

  useEffect(() => {
    if (!g) return;
    if (shown.current === null) { shown.current = g.depth; setWorldDepth(g.depth); return; }   // resume: no animation
    if (g.depth === shown.current) return;
    const from = shown.current, to = g.depth; shown.current = to;
    const ms = travelFor(Math.abs(to - from));
    setTimeout(() => {
      setTravel(ms); setWorldDepth(to); setSinking(true); sfx.sink(ms);
      const zf = zoneForDepth(from), zt = zoneForDepth(to);
      if (zf.id !== zt.id) setTimeout(() => { setBanner(zt); sfx.zone(); setTimeout(() => setBanner(null), 2700); }, ms * 0.5);
      setTimeout(() => setSinking(false), ms + 200);
    }, 700);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g?.depth]);
  useEffect(() => { if (g?.phase === 'revealed' || g?.phase === 'done') { const a = g.answers.find(x => x.idx === g.idx); if (a && TIER_ORDER.indexOf(a.tier as TierId) >= 4) setFx(x => x + 1); } }, [g?.idx, g?.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const depth = useCountUp(worldDepth, travel), score = useCountUp(g?.score ?? 0, 900);
  if (err === 'not_found') return <div className="screen"><div className="col panel"><p>Game not found.</p><button className="btn" onClick={() => navigate('/')}>{t('home')}</button></div></div>;
  if (!g) return <><World depth={0} /><div className="screen"><p className="panel">{t('loading')}</p></div></>;

  if (showResults) return <Results g={g} onHome={() => navigate('/')} />;
  const last = g.answers.find(a => a.idx === g.idx);

  return (
    <>
      <World depth={worldDepth} sinking={sinking} travelMs={travel} />
      <Corner showStats={{ depth, score }} />
      <div className="hud-top"><div className="dots" aria-label={`${t('prompt')} ${g.idx + 1} ${t('of')} ${g.total}`}>
        {Array.from({ length: g.total }, (_, i) => { const a = g.answers.find(x => x.idx === i); return <i key={i} className={a ? 'done' : i === g.idx ? 'now' : ''} style={a ? { ['--c' as any]: tierColor(a.tier) } : undefined} />; })}
      </div><small>{t('prompt')} {g.idx + 1} {t('of')} {g.total}</small></div>

      {banner && <div className="zone-banner" key={banner.id} role="status">{(lang === 'de' ? banner.de : banner.en).toUpperCase()}<small>{fmt(banner.from, lang)}m</small></div>}
      {fx > 0 && last && <div className="flash" key={`f${fx}`} style={{ ['--c' as any]: tierColor(last.tier) }} aria-hidden="true" />}
      <main className={`screen play ${fx > 0 && last && TIER_ORDER.indexOf(last.tier as TierId) >= 4 ? 'shake' : ''}`} key={fx > 0 && last ? `m${fx}` : 'm'} aria-live="polite">
        <div className="col">
          {!last && (g.phase === 'asking' || g.phase === 'idle') && cur && (
            <div className="panel prompt-card glow-b slide-up" key={g.idx}>
              <div className="n">{t('prompt')} {g.idx + 1} {t('of')} {g.total}</div>
              <h1 className="q" style={{ fontWeight: 400 }}>{cur.prompt}</h1>
              {!started ? (
                <><div className="dim">{t('sinkHint')}</div><div className="timer" role="timer">{untilStart || '…'}</div><div className="faint">{t('clockIn')} {untilStart}</div></>
              ) : (
                <>
                  <div className={`timer ${leftSec <= 5 ? 'low' : ''}`} role="timer" aria-label={`${leftSec}s`}>{leftSec}</div>
                  <div className={`timerbar ${leftSec <= 5 ? 'low' : ''}`}><i style={{ width: `${(leftMs / (SECONDS_PER_PROMPT * 1000)) * 100}%` }} /></div>
                  <form className="answer-form" style={{ marginTop: 12 }} onSubmit={e => { e.preventDefault(); void submit(); }}>
                    <input key={`in${wrongKey}`} ref={inputRef} className={miss ? 'wrong' : ''} value={text} maxLength={256} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder={t('typeHere')} aria-label={cur.prompt} onChange={e => { setText(e.target.value); setMiss(null); }}
                      onKeyDown={e => { if (e.key === 'Tab') { const s = preview?.correction ?? preview?.suggestions[0]; if (s) { e.preventDefault(); take(s); } } }} disabled={busy} />
                    <button className="btn" type="submit" disabled={busy || !text.trim()}>{t('submit')}</button>
                  </form>
                  <div className="feedback" aria-live="polite">
                    {miss && <div className="miss" key={`m${wrongKey}`} role="alert">✗ {t('wrongTry')} · {miss.left} {t('triesLeft')} — {t('tryAgain')}</div>}
                    {preview?.correction && <div className="autocorrect"><b>✓ {t('autocorrect')}:</b> “{text}” → <button type="button" className="chip ok" onClick={() => take(preview.correction!)}>{preview.correction}</button></div>}
                    {!preview?.correction && !!preview?.suggestions.length && <div className="suggest">{t('didYouMean')}: {preview.suggestions.map(s => <button type="button" className="chip" key={s} onClick={() => take(s)}>{s}</button>)}?</div>}
                  </div>
                </>
              )}
            </div>
          )}
          {last && cur && (
            <div className={`reveal ${last.tier === 'krillion' ? 'krillion' : ''}`} style={{ ['--c' as any]: tierColor(last.tier) }}>
              <Burst tier={last.tier} key={`${g.id}:${g.idx}`} />
              {last.points > 0 && <div className="depth-gain" key={`d${g.idx}`}>+{last.points * 10}m ▼</div>}
              <div className="tier">{last.timedOut ? t('timeUp') : (lang === 'de' ? TIER_BY_ID[last.tier as TierId].de : TIER_BY_ID[last.tier as TierId].en)}</div>
              <div className="ans">{last.timedOut ? '' : `“${last.canonical && last.corrected ? last.canonical : last.raw}”`}</div>
              <div className="gain">{last.points > 0 ? <>+<b>{last.points}</b> {t('pts')} · {t('sink')} {last.points * 10}m</> : t('stay')}</div>
              {last.corrected && last.canonical && last.raw.trim().toLowerCase() !== last.canonical.toLowerCase() && <div className="blurb" style={{ color: 'var(--t-schooler)' }}>✓ {t('autocorrect')}: “{last.raw}” → “{last.canonical}”</div>}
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
