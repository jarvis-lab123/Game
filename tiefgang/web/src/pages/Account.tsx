import React, { useEffect, useState } from 'react';
import { IS_LOCAL, api, clearSession, setSession, type Session } from '../api';
import { useApp } from '../store';
import { fmt } from '../components/Chrome';
import { Shell } from './Lists';

interface Stats { totalDives: number; bestScore: number; averageScore: number; totalDepth: number; currentStreak: number; bestStreak: number; dailyDives: number; bestDaily: number; archiveReplays: number; unlimitedDives: number; packChaptersDone: number; recent: { id: string; mode: string; ref: string; date: string | null; score: number }[]; }
interface Profile { id: string; name: string; friendCode: string; username: string | null; buddies: { id: string; days: number; en: string; de: string; earned: boolean }[]; }


function RecoveryModal({ code, onDone }: { code: string; onDone: () => void }) {
  const { t } = useApp();
  const [ok, setOk] = useState(false), [copied, setCopied] = useState(false);
  return (
    <div className="modal-back" role="presentation"><div className="modal panel glow-b" role="dialog" aria-modal="true" aria-label={t('recoveryTitle')}>
      <h2>{t('recoveryTitle')}</h2><p className="dim">{t('recoveryText')}</p>
      <div style={{ fontSize: 34, color: 'var(--gold)', textAlign: 'center', letterSpacing: 2, margin: '10px 0' }} aria-live="polite">{code}</div>
      <div className="row"><button className="btn small" onClick={async () => { try { await navigator.clipboard.writeText(code); setCopied(true); } catch { /* blocked */ } }}>{copied ? t('copied') : t('copy')}</button></div>
      <label className="switch"><span>{t('savedIt')}</span><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /></label>
      <button className="btn primary" style={{ width: '100%' }} disabled={!ok} onClick={onDone}>OK</button>
    </div></div>
  );
}

function AuthPanel({ hasProgress, onAuthed }: { hasProgress: boolean; onAuthed: () => void }) {
  const { t, reloadSession } = useApp();
  const [mode, setMode] = useState<'register' | 'login' | 'reset'>('register');
  const [u, setU] = useState(''), [pw, setPw] = useState(''), [rc, setRc] = useState(''), [merge, setMerge] = useState(true), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [code, setCode] = useState('');
  useEffect(() => setErr(''), [mode]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      if (mode === 'register') { const r = await api<{ recoveryCode: string }>('/api/auth/register', { method: 'POST', body: { username: u, password: pw } }); setCode(r.recoveryCode); }
      else if (mode === 'login') { const s = await api<Session>('/api/auth/login', { method: 'POST', body: { username: u, password: pw, mergeGuest: merge } }); setSession(s); reloadSession(); onAuthed(); }
      else { const r = await api<Session & { recoveryCode: string }>('/api/auth/reset', { method: 'POST', body: { username: u, recoveryCode: rc, newPassword: pw } }); setSession(r); setCode(r.recoveryCode); reloadSession(); }
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="panel glow-b">
      <p className="dim" style={{ marginTop: 0 }}>{t('guestNote')}</p>
      <div className="row" role="tablist">{(['register', 'login'] as const).map(m => <button key={m} role="tab" aria-selected={mode === m} className="btn small" style={mode === m ? { borderColor: 'var(--line)' } : undefined} onClick={() => setMode(m)}>{t(m)}</button>)}</div>
      <form onSubmit={submit} style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        <input className="field" value={u} onChange={e => setU(e.target.value)} placeholder={t('username')} aria-label={t('username')} autoComplete="username" autoCapitalize="off" maxLength={20} required />
        {mode === 'reset' && <input className="field" value={rc} onChange={e => setRc(e.target.value)} placeholder="XXXX-XXXX-XXXX-XXXX" aria-label={t('recoveryCode')} autoComplete="off" required />}
        <input className="field" type="password" value={pw} onChange={e => setPw(e.target.value)} placeholder={mode === 'reset' ? t('newPassword') : t('password')} aria-label={t('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} required />
        {mode === 'login' && hasProgress && <label className="switch"><span>{t('mergeGuest')}</span><input type="checkbox" checked={merge} onChange={e => setMerge(e.target.checked)} /></label>}
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn primary" style={{ minHeight: 56 }} disabled={busy}>{mode === 'reset' ? t('restore') : t(mode)}</button>
      </form>
      <button className="link-btn" onClick={() => setMode(mode === 'reset' ? 'login' : 'reset')}>{mode === 'reset' ? '← ' + t('login') : t('forgot')}</button>
      {code && <RecoveryModal code={code} onDone={() => { setCode(''); reloadSession(); onAuthed(); }} />}
    </div>
  );
}

function LocalBackup({ lang }: { lang: string }) {
  const [text, setText] = useState(''), [msg, setMsg] = useState('');
  const de = lang === 'de';
  return (
    <div className="panel glow-b">
      <h2>{de ? 'OFFLINE-VERSION · BACKUP' : 'OFFLINE VERSION · BACKUP'}</h2>
      <p className="dim" style={{ marginTop: 0 }}>{de ? 'Dein Fortschritt liegt nur in diesem Browser. Sichere ihn hier, um ihn auf ein anderes Gerät zu übertragen. Konten und Freunde gibt es in der Server-Version.' : 'Your progress lives only in this browser. Back it up here to move it to another device. Accounts and friends exist in the server version.'}</p>
      <div className="row wrap">
        <button className="btn small" onClick={async () => { const lb = await import('../local/localBackend'); const json = lb.exportBackup(); setText(json); try { await navigator.clipboard.writeText(json); setMsg(de ? 'In Zwischenablage kopiert ✓' : 'Copied to clipboard ✓'); } catch { setMsg(de ? 'Text unten kopieren' : 'Copy the text below'); } }}>{de ? 'EXPORTIEREN' : 'EXPORT'}</button>
        <button className="btn small" onClick={async () => { try { const lb = await import('../local/localBackend'); lb.importBackup(text); setMsg('✓'); setTimeout(() => location.reload(), 500); } catch (e: any) { setMsg(e.message); } }}>{de ? 'IMPORTIEREN' : 'IMPORT'}</button>
      </div>
      <textarea className="field" rows={4} value={text} onChange={e => setText(e.target.value)} aria-label="backup" style={{ marginTop: 8, fontSize: 16 }} />
      <div className="faint" role="status">{msg}</div>
    </div>
  );
}

interface Dev { id: string; device: string; lastUsedAt: number; current: boolean }
function AccountPanel({ username, onChanged }: { username: string; onChanged: () => void }) {
  const { t, reloadSession, lang } = useApp();
  const [devs, setDevs] = useState<Dev[]>([]), [oldP, setOldP] = useState(''), [newP, setNewP] = useState(''), [msg, setMsg] = useState(''), [del, setDel] = useState(''), [confirmDel, setConfirmDel] = useState(false);
  const load = () => api<Dev[]>('/api/auth/sessions').then(setDevs).catch(() => {});
  useEffect(() => { void load(); }, []);
  const logout = async () => { await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => {}); clearSession(); reloadSession(); onChanged(); };
  const changePw = async (e: React.FormEvent) => { e.preventDefault(); try { await api('/api/auth/change-password', { method: 'POST', body: { oldPassword: oldP, newPassword: newP } }); setMsg('✓'); setOldP(''); setNewP(''); load(); } catch (x: any) { setMsg(x.message); } };
  const delAcc = async () => { try { await api('/api/auth/account', { method: 'DELETE', body: { password: del } }); clearSession(); reloadSession(); onChanged(); } catch (x: any) { setMsg(x.message); } };
  return (
    <>
      <div className="panel glow-b row spread"><span>{t('signedInAs')} <b style={{ color: 'var(--gold)', fontWeight: 400, fontSize: 28 }}>{username}</b></span><button className="btn small" onClick={logout}>{t('logout')}</button></div>
      <div className="panel"><h2>{t('devices')}</h2>{devs.map(d => <div className="chapter" key={d.id}><span>{d.device || '—'} {d.current && <span className="ok">· {t('thisDevice')}</span>}<div className="faint" style={{ fontSize: 17 }}>{new Date(d.lastUsedAt).toLocaleString(lang === 'de' ? 'de-DE' : 'en-US')}</div></span>{!d.current && <button className="btn small" onClick={async () => { await api(`/api/auth/sessions/${d.id}`, { method: 'DELETE' }); load(); }}>{t('revoke')}</button>}</div>)}</div>
      <details className="panel"><summary style={{ cursor: 'pointer' }}>{t('changePw')}</summary>
        <form onSubmit={changePw} style={{ display: 'grid', gap: 8, marginTop: 8 }}>
          <input className="field" type="password" value={oldP} onChange={e => setOldP(e.target.value)} placeholder={t('oldPassword')} aria-label={t('oldPassword')} autoComplete="current-password" required />
          <input className="field" type="password" value={newP} onChange={e => setNewP(e.target.value)} placeholder={t('newPassword')} aria-label={t('newPassword')} autoComplete="new-password" minLength={8} required />
          <button className="btn small">{t('save')}</button>{msg && <div className={msg === '✓' ? 'ok' : 'err'} role="status">{msg}</div>}
        </form></details>
      <details className="panel"><summary style={{ cursor: 'pointer' }} className="err">{t('deleteAcc')}</summary>
        <p className="dim">{t('deleteWarn')}</p>
        <input className="field" type="password" value={del} onChange={e => setDel(e.target.value)} placeholder={t('password')} aria-label={t('password')} autoComplete="current-password" />
        <label className="switch"><span>{t('deleteWarn')}</span><input type="checkbox" checked={confirmDel} onChange={e => setConfirmDel(e.target.checked)} /></label>
        <button className="btn small" disabled={!confirmDel || !del} onClick={delAcc}>{t('deleteAcc')}</button></details>
    </>
  );
}

export function Account() {
  const { t, lang, session, renamed, reloadSession, navigate } = useApp();
  const [stats, setStats] = useState<Stats | null>(null), [prof, setProf] = useState<Profile | null>(null);
  const [name, setName] = useState(''), [msg, setMsg] = useState(''), [code, setCode] = useState(''), [mine, setMine] = useState(''), [tick, setTick] = useState(0);
  useEffect(() => { api<Stats>('/api/player/statistics').then(setStats).catch(() => {}); api<Profile>('/api/player/profile').then(p => { setProf(p); setName(p.name); }).catch(() => {}); }, [session?.playerId, tick]);
  const save = async () => { try { const r = await api<{ name: string }>('/api/player/profile', { method: 'PUT', body: { name } }); renamed(r.name); setMsg('✓'); } catch (e: any) { setMsg(e.message); } };
  const makeCode = async () => { const r = await api<{ code: string }>('/api/session/transfer-code', { method: 'POST', body: {} }); setMine(r.code); };
  const restore = async () => { try { const r = await api<Session>('/api/session/restore', { method: 'POST', body: { code } }); setSession(r); reloadSession(); setMsg('✓'); } catch (e: any) { setMsg(e.message); } };
  const row = (k: string, v: React.ReactNode) => <div className="kv"><span>{k}</span><b>{v}</b></div>;
  return (
    <Shell title={t('myProfile')} sub={lang === 'de' ? 'Dein Tauchlogbuch – gespeichert auf dem Server.' : 'Your diver’s logbook — saved on the server.'}>
      {IS_LOCAL && <LocalBackup lang={lang} />}
      {!IS_LOCAL && prof && (prof.username ? <AccountPanel username={prof.username} onChanged={() => setTick(x => x + 1)} /> : <AuthPanel hasProgress={(stats?.totalDives ?? 0) > 0} onAuthed={() => setTick(x => x + 1)} />)}
      <div className="panel"><label className="pixel faint" htmlFor="nm">{t('name')}</label>
        <div className="row"><input id="nm" className="field" value={name} maxLength={20} onChange={e => setName(e.target.value)} /><button className="btn small" onClick={save}>{t('save')}</button></div>
        <div className="faint" style={{ marginTop: 6 }}>{t('friendCode')}: <b style={{ color: 'var(--gold)', fontWeight: 400, fontSize: 26 }}>{prof?.friendCode}</b> {msg}</div></div>
      <div className="panel">
        {row(t('streak'), stats?.currentStreak ?? '…')}{row(t('bestStreak'), stats?.bestStreak ?? '…')}{row(t('dailyDives'), stats?.dailyDives ?? '…')}{row(t('bestDaily'), stats?.bestDaily ?? '…')}
        {row(t('totalDives'), stats?.totalDives ?? '…')}{row(t('avgScore'), stats?.averageScore ?? '…')}{row(t('totalDepth'), `${fmt(stats?.totalDepth ?? 0, lang)}m`)}
      </div>
      <div className="panel"><h2>{t('buddies')}</h2><div className="grid2">{prof?.buddies.map(b => <div key={b.id} className="pl" style={{ opacity: b.earned ? 1 : .4 }}><b>{lang === 'de' ? b.de : b.en}</b><small>{b.days}-{lang === 'de' ? 'Tage-Serie' : 'day streak'}{b.earned ? ' ✓' : ''}</small></div>)}</div></div>
      <div className="panel"><h2>{t('recent')}</h2>{stats?.recent.length ? stats.recent.map(r => <button key={r.id} className="link-btn kv" style={{ width: '100%' }} onClick={() => navigate(`/play/${r.id}`)}><span>{r.mode}{r.date ? ` · ${r.date}` : ''}</span><b>{r.score}</b></button>) : <div className="dim">{lang === 'de' ? 'Dein Logbuch beginnt mit deinem nächsten Tauchgang.' : 'Your logbook starts with your next dive.'}</div>}</div>
      {!IS_LOCAL && prof && !prof.username && <details className="panel"><summary style={{ cursor: 'pointer' }}>{t('transfer')}</summary>
        <div className="row"><button className="btn small" onClick={makeCode}>{t('makeCode')}</button>{mine && <b style={{ fontSize: 28, color: 'var(--gold)', fontWeight: 400 }}>{mine}</b>}</div>
        <div className="row" style={{ marginTop: 8 }}><input className="field" placeholder="CODE" value={code} onChange={e => setCode(e.target.value)} aria-label="transfer code" /><button className="btn small" onClick={restore}>{t('restore')}</button></div>
        <div className="faint" style={{ fontSize: 18, marginTop: 6 }}>{lang === 'de' ? 'Code ist 10 Minuten gültig. Auf dem neuen Gerät eingeben, um deinen Fortschritt zu übernehmen.' : 'Code is valid for 10 minutes. Enter it on your new device to carry your progress over.'}</div></details>}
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
      {IS_LOCAL && <div className="panel" role="note">{lang === 'de' ? 'Freunde und Ranglisten brauchen den Tiefgang-Server und sind in der Offline-HTML nicht verfügbar.' : 'Friends and leaderboards need the Tiefgang server and are not available in the offline HTML.'}</div>}
      <div className="panel"><div className="pixel faint">{t('friendCode')}</div><div style={{ fontSize: 40, color: 'var(--gold)' }}>{d?.friendCode}</div>
        <div className="row" style={{ marginTop: 8 }}><input className="field" value={code} placeholder={t('enterCode')} onChange={e => setCode(e.target.value.toUpperCase())} aria-label={t('enterCode')} /><button className="btn small" onClick={add}>{t('addFriend')}</button></div><div className="faint">{msg}</div></div>
      <div className="panel"><h2>{t('board')}</h2>{d?.finishedToday ? d.board.map((b, i) => <div className="kv" key={b.id}><span>{i + 1}. {b.name}{b.me ? ' ★' : ''}</span><b>{b.today}</b></div>) : <div className="dim">{t('boardLocked')}</div>}</div>
      <div className="panel">{d?.friends.length ? d.friends.map(f => <div className="chapter" key={f.id}><span>{f.name}</span><span className="row"><button className="btn small" onClick={async () => { await api(`/api/friends/${f.id}`, { method: 'DELETE' }); load(); }}>{t('remove')}</button><button className="btn small" onClick={async () => { await api(`/api/friends/${f.id}/block`, { method: 'POST', body: {} }); load(); }}>{t('block')}</button></span></div>) : <div className="dim">{t('noFriends')}</div>}</div>
    </Shell>
  );
}
