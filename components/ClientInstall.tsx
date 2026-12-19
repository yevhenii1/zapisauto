'use client';
import { useState } from 'react';
import { useLang } from '@/lib/i18n';
import { useInstall } from '@/lib/use-install';
import { ShareIco } from './ShareIco';

// Плашка «Додайте СТО на головний екран» на сторінці запису. ✕ ховає її на 30 днів.
// Після встановлення сторінка відкривається з іконки (назва й логотип СТО), і на iPhone працюють нагадування.
export function ClientInstall({ slug }: { slug: string }) {
  const { t } = useLang();
  const { mode, install, later } = useInstall(`zapisauto-install-later-${slug}`, 30);
  const [open, setOpen] = useState(false);

  if (mode === 'hidden') return null;

  return (
    <div className="pushBox instBox" role="status">
      <span className="pushIco" aria-hidden="true">📲</span>
      <div className="pushT">
        <b>{t('instT')}</b>
        <small>{mode === 'manual' ? t('instManual') : t('instP')}</small>
        {mode === 'ios' && open && <IosSteps />}
        {(mode === 'prompt' || (mode === 'ios' && !open)) && (
          <div className="pushBtns">
            {mode === 'prompt'
              ? <button type="button" className="btnSm pushOn" onClick={install}>{t('instBtn')}</button>
              : <button type="button" className="btnSm pushOn" onClick={() => setOpen(true)}>{t('instHow')}</button>}
          </div>
        )}
      </div>
      <button type="button" className="instX" aria-label={t('chatClose')} onClick={later}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
      </button>
    </div>
  );
}

// Три кроки для iPhone (також показуються в картці нагадувань)
export function IosSteps() {
  const { t } = useLang();
  return (
    <ol className="instSteps">
      <li><span>{t('instIos1')}</span> <ShareIco /></li>
      <li>{t('instIos2')}</li>
      <li>{t('instIos3')}</li>
    </ol>
  );
}
