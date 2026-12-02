import React, { useEffect, useState } from 'react';
import { api, setSession, type Session } from '../api';
import { useApp } from '../store';
import { fmt } from '../components/Chrome';
import { Shell } from './Lists';

interface Stats { totalDives: number; bestScore: number; averageScore: number; totalDepth: number; currentStreak: number; bestStreak: number; dailyDives: number; bestDaily: number; archiveReplays: number; unlimitedDives: number; packChaptersDone: number; recent: { id: string; mode: string; ref: string; date: string | null; score: number }[]; }
interface Profile { id: string; name: string; friendCode: string; buddies: { id: string; days: number; en: string; de: string; earned: boolean }[]; }

export function Account() {
  const { t, lang, session, renamed, reloadSession, navigate } = useApp();
  const [stats, setStats] = useState<Stats | null>(null), [prof, setProf] = useState<Profile | null>(null);
  const [name, setName] = useState(''), [msg, setMsg] = useState(''), [code, setCode] = useState(''), [mine, setMine] = useState('');
  useEffect(() => { api<Stats>('/api/player/statistics').then(setStats).catch(() => {}); api<Profile>('/api/player/profile').then(p => { setProf(p); setName(p.name); }).catch(() => {}); }, [session?.playerId]);
  const save = async () => { try { const r = await api<{ name: string }>('/api/player/profile', { method: 'PUT', body: { name } }); renamed(r.name); setMsg('✓'); } catch (e: any) { setMsg(e.message); } };
  const makeCode = async () => { const r = await api<{ code: string }>('/api/session/transfer-code', { method: 'POST', body: {} }); setMine(r.code); };
  const restore = async () => { try { const r = await api<Session>('/api/session/restore', { method: 'POST', body: { code } }); setSession(r); reloadSession(); setMsg('✓'); } catch (e: any) { setMsg(e.message); } };
  const row = (k: string, v: React.ReactNode) => <div className="kv"><span>{k}</span><b>{v}</b></div>;
  return (
    <Shell title={t('myProfile')} sub={lang === 'de' ? 'Dein Tauchlogbuch. Alles wird auf dem Server gespeichert – ganz ohne Konto.' : 'Your diver’s logbook. Saved on the server — no account needed.'}>
      <div className="panel"><label className="pixel faint" htmlFor="nm">{t('name')}</label>
        <div className="row"><input id="nm" className="field" value={name} maxLength={20} onChange={e => setName(e.target.value)} /><button className="btn small" onClick={save}>{t('save')}</button></div>
        <div className="faint" style={{ marginTop: 6 }}>{t('friendCode')}: <b style={{ color: 'var(--gold)', fontWeight: 400, fontSize: 26 }}>{prof?.friendCode}</b> {msg}</div></div>
      <div className="panel">
        {row(t('streak'), stats?.currentStreak ?? '…')}{row(t('bestStreak'), stats?.bestStreak ?? '…')}{row(t('dailyDives'), stats?.dailyDives ?? '…')}{row(t('bestDaily'), stats?.bestDaily ?? '…')}
        {row(t('totalDives'), stats?.totalDives ?? '…')}{row(t('avgScore'), stats?.averageScore ?? '…')}{row(t('totalDepth'), `${fmt(stats?.totalDepth ?? 0, lang)}m`)}
      </div>
      <div className="panel"><h2>{t('buddies')}</h2><div className="grid2">{prof?.buddies.map(b => <div key={b.id} className="pl" style={{ opacity: b.earned ? 1 : .4 }}><b>{lang === 'de' ? b.de : b.en}</b><small>{b.days}-{lang === 'de' ? 'Tage-Serie' : 'day streak'}{b.earned ? ' ✓' : ''}</small></div>)}</div></div>
      <div className="panel"><h2>{t('recent')}</h2>{stats?.recent.length ? stats.recent.map(r => <button key={r.id} className="link-btn kv" style={{ width: '100%' }} onClick={() => navigate(`/play/${r.id}`)}><span>{r.mode}{r.date ? ` · ${r.date}` : ''}</span><b>{r.score}</b></button>) : <div className="dim">{lang === 'de' ? 'Dein Logbuch beginnt mit deinem nächsten Tauchgang.' : 'Your logbook starts with your next dive.'}</div>}</div>
      <div className="panel"><h2>{t('transfer')}</h2>
        <div className="row"><button className="btn small" onClick={makeCode}>{t('makeCode')}</button>{mine && <b style={{ fontSize: 28, color: 'var(--gold)', fontWeight: 400 }}>{mine}</b>}</div>
        <div className="row" style={{ marginTop: 8 }}><input className="field" placeholder="CODE" value={code} onChange={e => setCode(e.target.value)} aria-label="transfer code" /><button className="btn small" onClick={restore}>{t('restore')}</button></div>
        <div className="faint" style={{ fontSize: 18, marginTop: 6 }}>{lang === 'de' ? 'Code ist 10 Minuten gültig. Auf dem neuen Gerät eingeben, um deinen Fortschritt zu übernehmen.' : 'Code is valid for 10 minutes. Enter it on your new device to carry your progress over.'}</div></div>
    </Shell>
  );
}

interface FriendsData { friendCode: string; friends: { id: string; name: string; today: number | null; hidden: boolean }[]; board: { id: string; name: string; today: number; me: boolean }[]; finishedToday: boolean; }
export function Friends() {
  const { t, lang } = useApp();
  const [d, setD] = useState<FriendsData | null>(null), [code, setCode] = useState(''), [msg, setMsg] = useState('');
  const load = () => api<FriendsData>('/api/friends').then(setD).catch(() => {});
  useEffect(() => { void load(); }, []);
  const add = async () => { try { const r = await api<{ name: string }>('/api/friends/add', { method: 'POST', body: { code } }); setMsg(`✓ ${r.name}`); setCode(''); load(); } catch (e: any) { setMsg(e.message); } };
  return (
    <Shell title={t('friends')} sub={lang === 'de' ? 'Vergleiche den Tages-Tauchgang mit Freunden – ohne Anmeldung, nur per Code.' : 'Compare the daily dive with friends — code based, no sign-in.'}>
      <div className="panel"><div className="pixel faint">{t('friendCode')}</div><div style={{ fontSize: 40, color: 'var(--gold)' }}>{d?.friendCode}</div>
        <div className="row" style={{ marginTop: 8 }}><input className="field" value={code} placeholder={t('enterCode')} onChange={e => setCode(e.target.value.toUpperCase())} aria-label={t('enterCode')} /><button className="btn small" onClick={add}>{t('addFriend')}</button></div><div className="faint">{msg}</div></div>
      <div className="panel"><h2>{t('board')}</h2>{d?.finishedToday ? d.board.map((b, i) => <div className="kv" key={b.id}><span>{i + 1}. {b.name}{b.me ? ' ★' : ''}</span><b>{b.today}</b></div>) : <div className="dim">{t('boardLocked')}</div>}</div>
      <div className="panel">{d?.friends.length ? d.friends.map(f => <div className="chapter" key={f.id}><span>{f.name}</span><span className="row"><button className="btn small" onClick={async () => { await api(`/api/friends/${f.id}`, { method: 'DELETE' }); load(); }}>{t('remove')}</button><button className="btn small" onClick={async () => { await api(`/api/friends/${f.id}/block`, { method: 'POST', body: {} }); load(); }}>{t('block')}</button></span></div>) : <div className="dim">{t('noFriends')}</div>}</div>
    </Shell>
  );
}
