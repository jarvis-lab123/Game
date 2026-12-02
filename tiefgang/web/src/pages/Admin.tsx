import React, { useEffect, useState } from 'react';
import { Shell } from './Lists';

interface Q { id: string; category: string; en: string; de: string; answers: string; }
export function Admin() {
  const [token, setToken] = useState(sessionStorage.getItem('tg.admin') ?? '');
  const [list, setList] = useState<Q[]>([]), [sel, setSel] = useState<Q | null>(null), [stats, setStats] = useState<any>(null), [msg, setMsg] = useState(''), [test, setTest] = useState(''), [result, setResult] = useState<any>(null);
  const call = async (path: string, method = 'GET', body?: unknown) => {
    const r = await fetch(path, { method, headers: { 'content-type': 'application/json', 'x-admin-token': token }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => null); if (!r.ok) throw new Error(j?.message ?? r.statusText); return j;
  };
  const load = async () => { try { sessionStorage.setItem('tg.admin', token); setList(await call('/api/admin/questions')); setStats(await call('/api/admin/stats')); setMsg(''); } catch (e: any) { setMsg(e.message); } };
  useEffect(() => { if (token) void load(); }, []);
  const save = async () => { if (!sel) return; try { await call(`/api/admin/questions/${sel.id}`, 'PUT', sel); setMsg('saved ✓'); load(); } catch (e: any) { setMsg(e.message); } };
  return (
    <Shell title="ADMIN">
      <div className="panel row"><input className="field" type="password" placeholder="admin token" value={token} onChange={e => setToken(e.target.value)} aria-label="admin token" /><button className="btn small" onClick={load}>LOAD</button></div>
      {msg && <div className="panel err">{msg}</div>}
      {stats && <div className="panel"><div className="kv"><span>players</span><b>{stats.players}</b></div><div className="kv"><span>completed dives</span><b>{stats.games}</b></div>{stats.unmatched.slice(0, 8).map((u: any, i: number) => <div className="kv" key={i}><span>{u.question_id}: “{u.raw}”</span><b>{u.n}×</b></div>)}</div>}
      <div className="panel"><h2>QUESTIONS ({list.length})</h2><select className="field" onChange={e => setSel(list.find(q => q.id === e.target.value) ?? null)} value={sel?.id ?? ''} aria-label="question"><option value="">— select —</option>{list.map(q => <option key={q.id} value={q.id}>{q.id} · {q.en.slice(0, 50)}</option>)}</select>
        <button className="btn small" style={{ marginTop: 8 }} onClick={() => setSel({ id: `custom-${Date.now().toString(36)}`, category: 'objects', en: '', de: '', answers: 'Answer1, Answer2=Alias | ... | ... | ... | ... | ' })}>+ NEW</button></div>
      {sel && <div className="panel" style={{ display: 'grid', gap: 8 }}>
        <input className="field" value={sel.id} readOnly aria-label="id" />
        <input className="field" value={sel.category} onChange={e => setSel({ ...sel, category: e.target.value })} aria-label="category" />
        <input className="field" value={sel.en} onChange={e => setSel({ ...sel, en: e.target.value })} aria-label="prompt en" placeholder="Prompt (EN)" />
        <input className="field" value={sel.de} onChange={e => setSel({ ...sel, de: e.target.value })} aria-label="prompt de" placeholder="Frage (DE)" />
        <textarea className="field" rows={10} value={sel.answers} onChange={e => setSel({ ...sel, answers: e.target.value })} aria-label="answers" style={{ fontSize: 18 }} />
        <div className="faint" style={{ fontSize: 18 }}>6 tier groups separated by “|” (plankton | too clever | schooler | rare | deep cut | krillion); “,” separates answers, “=” aliases.</div>
        <div className="row"><button className="btn small" onClick={save}>SAVE</button><button className="btn small" onClick={async () => { await call(`/api/admin/questions/${sel.id}`, 'DELETE'); setSel(null); load(); }}>DELETE</button></div>
        <div className="row"><input className="field" value={test} onChange={e => setTest(e.target.value)} placeholder="test an answer" aria-label="test answer" /><button className="btn small" onClick={async () => { try { await call(`/api/admin/questions/${sel.id}`, 'PUT', sel); setResult(await call('/api/admin/test-answer', 'POST', { questionId: sel.id, answer: test })); } catch (e: any) { setMsg(e.message); } }}>TEST</button></div>
        {result && <pre style={{ margin: 0, fontSize: 18, whiteSpace: 'pre-wrap' }}>{JSON.stringify(result, null, 1)}</pre>}
      </div>}
    </Shell>
  );
}
