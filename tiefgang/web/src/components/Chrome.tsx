import React, { useEffect, useState } from 'react';
import { useApp } from '../store';
import { HOWTO } from '../i18n';
import { sfx } from '../audio';
import { useInstall, useOnline } from '../install';

export const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => {
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, [onClose]);
  const { t } = useApp();
  return (
    <div className="modal-back" onClick={onClose} role="presentation">
      <div className="modal panel glow-b" role="dialog" aria-modal="true" aria-label={title} onClick={e => e.stopPropagation()}>
        <div className="row spread"><h2>{title}</h2><button className="icon-btn" aria-label={t('close')} onClick={onClose}>×</button></div>
        {children}
      </div>
    </div>
  );
};

export const HowTo: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { lang, t } = useApp();
  return <Modal title={t('howto').replace('► ', '')} onClose={onClose}><ol style={{ paddingLeft: 22, margin: 0, display: 'grid', gap: 8 }}>{HOWTO[lang].map((s, i) => <li key={i}>{s}</li>)}</ol></Modal>;
};

export const SettingsModal: React.FC = () => {
  const { settings, update, t, setShowSettings } = useApp();
  return (
    <Modal title={t('settings')} onClose={() => setShowSettings(false)}>
      <div className="switch"><label htmlFor="lang">{t('language')}</label>
        <select id="lang" className="field" style={{ width: 150 }} value={settings.lang} onChange={e => update({ lang: e.target.value as 'en' | 'de' })}><option value="en">English</option><option value="de">Deutsch</option></select></div>
      <div className="switch"><label htmlFor="snd">{t('sound')}</label><input id="snd" type="checkbox" checked={settings.sound} onChange={e => update({ sound: e.target.checked })} /></div>
      <div className="switch"><label htmlFor="mus">{t('music')}</label><input id="mus" type="checkbox" checked={settings.music} onChange={e => update({ music: e.target.checked })} /></div>
      <div className="switch"><label htmlFor="vol">{t('volume')}</label><input id="vol" type="range" min={0} max={1} step={0.05} value={settings.volume} onChange={e => update({ volume: Number(e.target.value) })} /></div>
      <div className="switch"><label htmlFor="rm">{t('reduced')}</label><input id="rm" type="checkbox" checked={settings.reducedMotion} onChange={e => update({ reducedMotion: e.target.checked })} /></div>
      <div className="switch"><label htmlFor="cb">{t('colorblind')}</label><input id="cb" type="checkbox" checked={settings.colorblind} onChange={e => update({ colorblind: e.target.checked })} /></div>
    </Modal>
  );
};

export const InstallButton: React.FC = () => {
  const { t } = useApp(); const i = useInstall();
  if (i.standalone) return null;
  if (i.canPrompt) return <button className="btn small" onClick={i.prompt}>{t('installApp')}</button>;
  if (i.ios) return <div className="faint" style={{ fontSize: 18 }}>{t('installHelpIos')}</div>;
  return null;
};
export const OfflineBanner: React.FC = () => { const on = useOnline(); const { t } = useApp(); return on ? null : <div className="toast" role="alert" style={{ top: 'calc(10px + env(safe-area-inset-top))', bottom: 'auto', zIndex: 300 }}>{t('offline')}</div>; };

export const MenuDrawer: React.FC = () => {
  const { t, navigate, route, setShowMenu, setShowSettings } = useApp();
  const items: [string, string, string][] = [['/', '▼', 'dailyDive'], ['/unlimited', '∞', 'unlimited'], ['/party', '🐡', 'party'], ['/archive', '⟲', 'archive'], ['/packs', '▤', 'packs'], ['/account', '☺', 'myProfile'], ['/friends', '♥', 'friends'], ['/faq', '?', 'faq']];
  return (
    <>
      <div className="modal-back" style={{ zIndex: 105 }} onClick={() => setShowMenu(false)} role="presentation" />
      <nav className="drawer" aria-label="Menu">
        <div className="row spread"><span className="title" style={{ fontSize: 16, letterSpacing: 2, animation: 'none' }}>TIEFGANG</span><button className="icon-btn" aria-label={t('close')} onClick={() => setShowMenu(false)}>×</button></div>
        <div className="group">{t('dailyDive').toUpperCase()}</div>
        {items.map(([path, ic, k]) => (
          <a key={path} href={path} className={route.split('?')[0] === path ? 'active' : ''} onClick={e => { e.preventDefault(); sfx.click(); navigate(path); }}><span aria-hidden>{ic}</span>{t(k as any).replace(' ⟲', '').replace(' ∞', '')}</a>
        ))}
        <button className="nav" onClick={() => { setShowMenu(false); setShowSettings(true); }}><span aria-hidden>⚙</span>{t('settings')}</button>
        <a href="/privacy" onClick={e => { e.preventDefault(); navigate('/privacy'); }}><span aria-hidden>🔒</span>{t('privacy')}</a>
        <InstallButton />
        <div className="faint" style={{ marginTop: 'auto', fontSize: 18 }}>{t('free')}</div>
      </nav>
    </>
  );
};

/** Corner buttons shown on all non-play screens */
export const Corner: React.FC<{ showStats?: { depth: number; score: number } }> = ({ showStats }) => {
  const { t, lang, setShowMenu, settings, update } = useApp();
  return (
    <>
      <div className="hud-corner hud-left">
        {showStats && <div className="stat"><small>{t('depth')}</small><b>{fmt(showStats.depth, lang)}m</b></div>}
        <button className="icon-btn" aria-label={t('menu')} onClick={() => { sfx.click(); setShowMenu(true); }}>☰</button>
      </div>
      <div className="hud-corner hud-right">
        {showStats && <div className="stat score"><small>{t('score')}</small><b>{showStats.score}</b></div>}
        <button className="icon-btn" aria-label={t('mute')} aria-pressed={settings.sound} onClick={() => update({ sound: !settings.sound })}>{settings.sound ? '🔊' : '🔇'}</button>
      </div>
    </>
  );
};

export const fmt = (n: number, lang: string) => n.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US');

export function useCountUp(target: number, ms = 800): number {
  const [v, setV] = useState(target);
  const { settings } = useApp();
  useEffect(() => {
    if (settings.reducedMotion) { setV(target); return; }
    const from = v, t0 = performance.now(); let raf = 0;
    const step = (t: number) => { const p = Math.min(1, (t - t0) / ms); setV(Math.round(from + (target - from) * (1 - (1 - p) ** 3))); if (p < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target]);
  return v;
}
export const useTimeLeft = (resetsAt: number | null, offset: number) => {
  const [n, setN] = useState(Date.now() + offset);
  useEffect(() => { const i = setInterval(() => setN(Date.now() + offset), 1000); return () => clearInterval(i); }, [offset]);
  if (!resetsAt) return '';
  const s = Math.max(0, Math.floor((resetsAt - n) / 1000)); const p = (x: number) => String(x).padStart(2, '0');
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};
