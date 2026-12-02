// "Add to home screen" support: captures the browser's install prompt (Chrome/Edge/Android) and detects iOS / standalone mode.
import { useEffect, useState } from 'react';
let deferred: any = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; listeners.forEach(f => f()); });
  addEventListener('appinstalled', () => { deferred = null; listeners.forEach(f => f()); });
}
export const isStandalone = () => typeof window !== 'undefined' && (matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true || /TiefgangApp/.test(navigator.userAgent));
export const isIos = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent);
export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force(x => x + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  return {
    standalone: isStandalone(), canPrompt: !!deferred, ios: isIos() && !isStandalone(),
    prompt: async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; listeners.forEach(f => f()); },
  };
}
export function useOnline() {
  const [on, setOn] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  useEffect(() => { const a = () => setOn(true), b = () => setOn(false); addEventListener('online', a); addEventListener('offline', b); return () => { removeEventListener('online', a); removeEventListener('offline', b); }; }, []);
  return on;
}
