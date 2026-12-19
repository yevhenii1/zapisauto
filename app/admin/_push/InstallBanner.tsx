'use client';
import { useEffect, useState } from 'react';
import { useAdminT } from '@/lib/admin-i18n';

// Плашка «Встановіть ZapisAuto на телефон» вгорі панелі власника.
// Android / Chrome на комп'ютері: кнопка «Встановити» відкриває системне вікно встановлення.
// iPhone: покрокова інструкція (Apple не дозволяє встановлювати кнопкою).
// Якщо панель уже відкрита з іконки, плашки немає.

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
type Mode = 'hidden' | 'prompt' | 'ios' | 'manual';

const LATER_KEY = 'zapisauto-install-later';
const LATER_DAYS = 14;

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /Android/i.test(navigator.userAgent);
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

function laterActive() {
  try { return Number(localStorage.getItem(LATER_KEY) || 0) > Date.now(); } catch { return false; }
}

// Іконка «Поділитися» як у Safari: квадрат зі стрілкою вгору
const ShareIco = () => (
  <svg viewBox="0 0 24 24" className="instShare" aria-hidden="true">
    <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
);

export function InstallBanner() {
  const t = useAdminT();
  const [mode, setMode] = useState<Mode>('hidden');
  const [evt, setEvt] = useState<InstallPrompt | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isStandalone() || laterActive()) return;
    if (isIos()) { setMode('ios'); return; }

    // Chrome сам каже, що сайт можна встановити — тоді показуємо кнопку
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as InstallPrompt); setMode('prompt'); };
    const onInstalled = () => setMode('hidden');
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    // Android без системної кнопки (Samsung Internet, Firefox, старий Chrome) — підказка через меню
    const timer = isAndroid() ? window.setTimeout(() => setMode((m) => (m === 'hidden' ? 'manual' : m)), 4000) : 0;

    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      window.clearTimeout(timer);
    };
  }, []);

  async function install() {
    if (!evt) return;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    setEvt(null);
    if (outcome === 'accepted') setMode('hidden');
  }

  function later() {
    try { localStorage.setItem(LATER_KEY, String(Date.now() + LATER_DAYS * 864e5)); } catch { /* ignore */ }
    setMode('hidden');
  }

  if (mode === 'hidden') return null;

  return (
    <div className="pushBox" role="status">
      <span className="pushIco" aria-hidden="true">📲</span>
      <div className="pushT">
        <b>{t('instT')}</b>
        <small>{mode === 'ios' ? t('instIosP') : mode === 'manual' ? t('instManual') : t('instP')}</small>

        {mode === 'ios' && open && (
          <ol className="instSteps">
            <li><span>{t('instIos1')}</span> <ShareIco /></li>
            <li>{t('instIos2')}</li>
            <li>{t('instIos3')}</li>
          </ol>
        )}

        <div className="pushBtns">
          {mode === 'prompt' && (
            <button type="button" className="btnSm pushOn" onClick={install}>{t('instBtn')}</button>
          )}
          {mode === 'ios' && !open && (
            <button type="button" className="btnSm pushOn" onClick={() => setOpen(true)}>{t('instHow')}</button>
          )}
          <button type="button" className="btnSm" onClick={later}>{t('pushLater')}</button>
        </div>
      </div>
    </div>
  );
}