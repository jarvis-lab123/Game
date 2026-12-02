import React, { useEffect, useState } from 'react';
import { IS_LOCAL, api, clockOffset, type GameView } from '../api';
import { useApp } from '../store';
import { Corner, HowTo, InstallButton, useTimeLeft } from '../components/Chrome';
import { World } from '../components/World';
import { Puffer } from '../sprites';
import { sfx } from '../audio';

interface Daily { date: string; dayNumber: number; resetsAt: number; serverNow: number; played: { gameId: string; status: string; score: number } | null; }

export function Home() {
  const { t, navigate, lang, ready } = useApp();
  const [daily, setDaily] = useState<Daily | null>(null);
  const [active, setActive] = useState<GameView | null>(null);
  const [howto, setHowto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (!ready) return; api<Daily>('/api/daily/current').then(setDaily).catch(() => setErr(t('error'))); api<GameView | null>('/api/game/active').then(setActive).catch(() => {}); }, [ready, lang]);
  const left = useTimeLeft(daily?.resetsAt ?? null, daily ? clockOffset(daily.serverNow) : 0);

  const begin = async () => {
    sfx.descend(); setBusy(true);
    try {
      if (daily?.played?.status === 'complete') return navigate(`/play/${daily.played.gameId}`);
      const g = await api<GameView>('/api/daily/start', { method: 'POST', body: {} }); navigate(`/play/${g.id}`);
    } catch { setErr(t('error')); setBusy(false); }
  };
  const done = daily?.played?.status === 'complete';
  const inProgress = daily?.played?.status === 'active';
  return (
    <>
      <World depth={0} hideDiver />
      <Corner />
      <main className="screen" style={{ justifyContent: 'space-between' }}>
        <div className="col" style={{ paddingTop: 70 }}>
          <h1 className="title">TIEFGANG</h1>
          <p className="tag">{t('tagline')}</p>
          <p className="sub">{t('sub')}</p>
        </div>
        <div className="col" style={{ marginTop: 'auto', paddingTop: 260 }}>
          <button className="link-btn" onClick={() => setHowto(true)}>{t('howto')}</button>
          {!IS_LOCAL && <button className="btn mode-card glow-b" style={{ borderColor: 'var(--line)' }} onClick={() => { sfx.click(); navigate('/party'); }}>
            <span className="badge">{t('partyTag')}</span><Puffer scale={4} /><span className="name">{t('party')}</span>
          </button>}
          {active && active.mode !== 'daily' && <button className="btn" onClick={() => navigate(`/play/${active.id}`)}>{t('resumeNote')} → {t('resume')}</button>}
          <button className="btn primary" disabled={busy || !daily} onClick={begin}>{done ? t('seeResult') : inProgress ? t('resume') : t('begin')}</button>
          {done && <div className="free-ribbon">{t('played')} · {daily!.played!.score} {t('pts')} · {t('nextDiveIn')} {left}</div>}
          <div className="pixel faint" style={{ textShadow: '0 1px 3px #000' }}>{t('dive')} #{daily?.dayNumber ?? '…'}</div>
          <div className="mode-row">
            <button className="btn small" onClick={() => navigate('/archive')}>{t('archive')}</button>
            <button className="btn small" onClick={() => navigate('/packs')}>{t('packs')}</button>
            <button className="btn small" onClick={() => navigate('/unlimited')}>{t('unlimited')}</button>
          </div>
          <InstallButton />
          <div className="free-ribbon">{t('free')}</div>
          {err && <div className="err" role="alert">{err}</div>}
        </div>
      </main>
      {howto && <HowTo onClose={() => setHowto(false)} />}
    </>
  );
}
