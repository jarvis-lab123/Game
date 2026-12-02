import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Lang } from '@shared/types';
import { IS_LOCAL, api, ensureSession, getSession, setApiLang, type Session } from './api';
import { audioState, setMusic, unlockAudio } from './audio';
import { tr, type Key } from './i18n';

export interface Settings { lang: Lang; sound: boolean; music: boolean; volume: number; reducedMotion: boolean; colorblind: boolean; }
const SKEY = 'tg.settings';
const detectLang = (): Lang => (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('de') ? 'de' : 'en');
const defaults = (): Settings => ({ lang: detectLang(), sound: true, music: false, volume: 0.6, reducedMotion: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches, colorblind: false });
const loadSettings = (): Settings => { try { return { ...defaults(), ...JSON.parse(localStorage.getItem(SKEY) ?? '{}') }; } catch { return defaults(); } };

interface Ctx {
  settings: Settings; update: (p: Partial<Settings>) => void; t: (k: Key) => string; lang: Lang;
  session: Session | null; ready: boolean; renamed: (name: string) => void; reloadSession: () => void;
  route: string; navigate: (to: string) => void; showSettings: boolean; setShowSettings: (b: boolean) => void; showMenu: boolean; setShowMenu: (b: boolean) => void;
}
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [session, setSession] = useState<Session | null>(getSession());
  const [ready, setReady] = useState(false);
  // offline file:// build cannot use the History API for paths, so it routes through the URL hash
  const readRoute = () => (IS_LOCAL ? location.hash.slice(1) || '/' : location.pathname + location.search);
  const [route, setRoute] = useState(readRoute);
  const [showSettings, setShowSettings] = useState(false);
  const [showMenu, setShowMenu] = useState(false);

  const boot = useCallback(() => { ensureSession().then(s => { setSession(s); setReady(true); }).catch(() => setReady(true)); }, []);
  useEffect(boot, [boot]);
  useEffect(() => { const f = () => setRoute(readRoute()); const ev = IS_LOCAL ? 'hashchange' : 'popstate'; addEventListener(ev, f); return () => removeEventListener(ev, f); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setApiLang(settings.lang); document.documentElement.lang = settings.lang;
    document.documentElement.dataset.motion = settings.reducedMotion ? 'reduced' : 'full';
    document.documentElement.dataset.cb = settings.colorblind ? '1' : '0';
    audioState.sound = settings.sound; audioState.volume = settings.volume;
    localStorage.setItem(SKEY, JSON.stringify(settings));
  }, [settings]);
  useEffect(() => { if (settings.music) { const on = () => setMusic(true); addEventListener('pointerdown', on, { once: true }); return () => removeEventListener('pointerdown', on); } setMusic(false); }, [settings.music]);
  useEffect(() => { const f = () => unlockAudio(); addEventListener('pointerdown', f, { once: true }); return () => removeEventListener('pointerdown', f); }, []);

  const update = useCallback((p: Partial<Settings>) => {
    setSettings(s => { const n = { ...s, ...p }; if (getSession()) api('/api/settings', { method: 'PUT', body: n }).catch(() => {}); return n; });
  }, []);
  const navigate = useCallback((to: string) => { if (IS_LOCAL) location.hash = to; else history.pushState({}, '', to); setRoute(to); setShowMenu(false); scrollTo(0, 0); }, []);
  const value = useMemo<Ctx>(() => ({
    settings, update, lang: settings.lang, t: (k: Key) => tr(settings.lang, k), session, ready,
    renamed: (name: string) => setSession(s => (s ? { ...s, name } : s)), reloadSession: boot,
    route, navigate, showSettings, setShowSettings, showMenu, setShowMenu,
  }), [settings, update, session, ready, route, navigate, showSettings, showMenu, boot]);
  return <C.Provider value={value}>{children}</C.Provider>;
};

/** Countdown derived from an authoritative server deadline, not from a browser timer. */
export function useServerClock(offset: number, ms = 100) {
  const [n, setN] = useState(() => Date.now() + offset);
  useEffect(() => { const i = setInterval(() => setN(Date.now() + offset), ms); return () => clearInterval(i); }, [offset, ms]);
  return n;
}
