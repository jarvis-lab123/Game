import React, { useEffect, useState } from 'react';
import { api, type GameView } from '../api';
import { useApp } from '../store';
import { Corner, fmt } from '../components/Chrome';
import { World } from '../components/World';
import { sfx } from '../audio';

const Shell: React.FC<{ title: string; sub?: string; children: React.ReactNode; depth?: number }> = ({ title, sub, children, depth = 0 }) => {
  const { navigate, t } = useApp();
  return (
    <>
      <World depth={depth} hideDiver /><Corner />
      <main className="screen"><div className="col" style={{ paddingTop: 64 }}>
        <h1 className="title" style={{ fontSize: 'clamp(20px,6vw,30px)', animation: 'none' }}>{title}</h1>
        {sub && <p className="sub" style={{ fontSize: 22 }}>{sub}</p>}
        {children}
        <button className="btn small" onClick={() => navigate('/')}>{t('home')}</button>
      </div></main>
    </>
  );
};
export { Shell };

export function Unlimited() {
  const { t, navigate, lang } = useApp();
  const [s, setS] = useState<{ completed: number; best: number; total: number; nextNumber: number } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api('/api/unlimited/stats').then(setS).catch(() => {}); }, []);
  const go = async () => { setBusy(true); sfx.descend(); const v = await api<GameView>('/api/unlimited/start', { method: 'POST', body: {} }); navigate(`/play/${v.id}`); };
  return (
    <Shell title={t('endless')} sub={t('endlessSub')}>
      <div className="panel"><div className="kv"><span>{t('completed')}</span><b>{s?.completed ?? '…'}</b></div><div className="kv"><span>{t('best')}</span><b>{s?.best ?? '…'} {t('pts')}</b></div><div className="kv"><span>{t('totalDepth')}</span><b>{fmt((s?.total ?? 0) * 10, lang)}m</b></div></div>
      <button className="btn primary" disabled={busy} onClick={go}>{t('begin')}</button>
      <div className="free-ribbon">{t('free')}</div>
    </Shell>
  );
}

export function Archive() {
  const { t, navigate, lang } = useApp();
  const [items, setItems] = useState<{ date: string; dayNumber: number; best: number | null; plays: number }[]>([]);
  const [page, setPage] = useState(0), [more, setMore] = useState(false), [busy, setBusy] = useState('');
  useEffect(() => { api<{ items: typeof items; hasMore: boolean }>(`/api/archive?page=${page}`).then(r => { setItems(p => (page === 0 ? r.items : [...p, ...r.items])); setMore(r.hasMore); }).catch(() => {}); }, [page]);
  const play = async (date: string) => { setBusy(date); const v = await api<GameView>('/api/archive/start', { method: 'POST', body: { date } }); navigate(`/play/${v.id}`); };
  return (
    <Shell title={t('archive').replace(' ⟲', '')} sub={lang === 'de' ? 'Jeder vergangene Tauchgang, wieder abrufbar. Replays zählen nicht für die Serie.' : 'Every past dive, resurfaced. Replays do not extend your streak.'}>
      {!items.length && <div className="panel dim">{lang === 'de' ? 'Noch keine vergangenen Tauchgänge – komm morgen wieder.' : 'No past dives yet — come back tomorrow.'}</div>}
      {items.map(i => (
        <div className="panel row spread" key={i.date}>
          <div><b style={{ fontWeight: 400, fontSize: 26 }}>{t('dive')} #{i.dayNumber}</b><div className="faint">{i.date} · {i.best === null ? t('notPlayed') : `${t('best')} ${i.best}`}</div></div>
          <button className="btn small" disabled={busy === i.date} onClick={() => play(i.date)}>{i.plays ? t('replay') : t('play')}</button>
        </div>
      ))}
      {more && <button className="btn" onClick={() => setPage(p => p + 1)}>{t('loadMore')}</button>}
    </Shell>
  );
}

interface PackView { id: string; title: string; tagline: string; accent: string; chapters: { chapter: number; prompts: number; best: number | null; unlocked: boolean }[]; completed: number; }
export function Packs() {
  const { t, navigate, lang } = useApp();
  const [packs, setPacks] = useState<PackView[]>([]);
  useEffect(() => { api<PackView[]>('/api/packs').then(setPacks).catch(() => {}); }, [lang]);
  return (
    <Shell title={t('packs')} sub={lang === 'de' ? 'Kapitel für Kapitel – alle Pakete sind kostenlos.' : 'Chapter by chapter — every pack is free.'}>
      {packs.map(p => (
        <button key={p.id} className="btn panel pack-card" style={{ ['--accent-c' as any]: p.accent, textAlign: 'left', letterSpacing: 1 }} onClick={() => navigate(`/packs/${p.id}`)}>
          <div style={{ fontSize: 22, letterSpacing: 3 }}>{p.title.toUpperCase()}</div>
          <div className="dim" style={{ fontFamily: 'var(--font-body)', fontSize: 20, letterSpacing: 0, textTransform: 'none' }}>{p.chapters.length} {lang === 'de' ? 'Kapitel' : 'chapters'} · {p.tagline}</div>
          <div className="faint" style={{ fontFamily: 'var(--font-body)', fontSize: 18, letterSpacing: 0 }}>{p.completed}/{p.chapters.length} {t('completed')}</div>
        </button>
      ))}
    </Shell>
  );
}

export function PackDetail({ id }: { id: string }) {
  const { t, navigate, lang, route } = useApp();
  const [pack, setPack] = useState<PackView | null>(null);
  const [busy, setBusy] = useState(-1);
  useEffect(() => { api<PackView[]>('/api/packs').then(p => setPack(p.find(x => x.id === id) ?? null)).catch(() => {}); }, [id, lang, route]);
  const go = async (n: number) => { setBusy(n); const v = await api<GameView>(`/api/packs/${id}/chapters/${n}/start`, { method: 'POST', body: {} }); navigate(`/play/${v.id}`); };
  if (!pack) return <Shell title={t('packs')}><div className="panel">{t('loading')}</div></Shell>;
  return (
    <Shell title={pack.title} sub={pack.tagline}>
      <div className="panel">{pack.chapters.map(c => (
        <div className="chapter" key={c.chapter}>
          <div><b style={{ fontWeight: 400 }}>{t('chapter')} {c.chapter + 1}</b><div className="faint">{c.prompts} {t('prompt').toLowerCase()} · {c.best === null ? t('notPlayed') : `${t('best')} ${c.best}/${c.prompts * 100}`}</div></div>
          <button className="btn small" disabled={!c.unlocked || busy >= 0} onClick={() => go(c.chapter)}>{c.unlocked ? (c.best === null ? t('play') : t('replay')) : t('locked')}</button>
        </div>))}</div>
      <button className="btn small" onClick={() => navigate('/packs')}>← {t('packs')}</button>
    </Shell>
  );
}
