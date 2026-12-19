'use client';
import { useState } from 'react';
import { useAdminT } from '@/lib/admin-i18n';
import { useInstall } from '@/lib/use-install';
import { ShareIco } from '@/components/ShareIco';

// Плашка «Встановіть ZapisAuto на телефон» вгорі панелі власника.
// Android / Chrome на комп'ютері: кнопка «Встановити» відкриває системне вікно встановлення.
// iPhone: покрокова інструкція (Apple не дозволяє встановлювати кнопкою).
// Якщо панель уже відкрита з іконки, плашки немає.
export function InstallBanner() {
  const t = useAdminT();
  const { mode, install, later } = useInstall('zapisauto-install-later', 14);
  const [open, setOpen] = useState(false);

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
