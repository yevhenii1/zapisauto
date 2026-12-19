'use client';
import { useEffect, useState } from 'react';

// Спільна логіка «Встановити застосунок» — для панелі власника і для сторінки СТО.
//   'prompt' — Chrome/Android дозволяє встановити кнопкою (системне вікно)
//   'ios'    — iPhone: лише вручну через «Поділитися» → «На початковий екран»
//   'manual' — Android без системної кнопки (Samsung Internet, Firefox, старий Chrome): через меню ⋮
//   'hidden' — уже відкрито з іконки, або «Пізніше», або комп'ютер без підтримки

export type InstallMode = 'hidden' | 'prompt' | 'ios' | 'manual';

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = () => /Android/i.test(navigator.userAgent);
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function useInstall(laterKey: string, laterDays: number) {
  const [mode, setMode] = useState<InstallMode>('hidden');
  const [evt, setEvt] = useState<InstallPrompt | null>(null);

  useEffect(() => {
    if (isStandalone()) return;
    try { if (Number(localStorage.getItem(laterKey) || 0) > Date.now()) return; } catch { /* ignore */ }
    if (isIos()) { setMode('ios'); return; }

    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallPrompt); setMode('prompt'); };
    const onInstalled = () => setMode('hidden');
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    const timer = isAndroid() ? window.setTimeout(() => setMode((m) => (m === 'hidden' ? 'manual' : m)), 4000) : 0;

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      window.clearTimeout(timer);
    };
  }, [laterKey]);

  async function install() {
    if (!evt) return;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    setEvt(null);
    if (outcome === 'accepted') setMode('hidden');
  }

  function later() {
    try { localStorage.setItem(laterKey, String(Date.now() + laterDays * 864e5)); } catch { /* ignore */ }
    setMode('hidden');
  }

  return { mode, install, later };
}
