'use client';
import { useEffect, useState } from 'react';
import { useLang } from '@/lib/i18n';
import { clientPushState, clientPushSubscribe, type ClientPushState } from '@/lib/client-push';
import { addVisitToken } from '@/lib/visits';
import { IosSteps } from './ClientInstall';

// Картка «Нагадати про візит?» на сторінці візиту.
// Якщо дозвіл уже є — тихо прив'язуємо цей запис і показуємо «Нагадування увімкнено».
export function RemindCard({ slug, token }: { slug: string; token: string }) {
  const { t, lang } = useLang();
  const [state, setState] = useState<ClientPushState | 'loading'>('loading');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);

  useEffect(() => {
    addVisitToken(slug, token);   // цей запис має бути серед токенів телефона до прив'язки
    const s = clientPushState();
    setState(s);
    if (s === 'granted') clientPushSubscribe(slug, lang, false).catch(() => {});
  }, [slug, token, lang]);

  async function enable() {
    setBusy(true);
    setErr(false);
    try { setState(await clientPushSubscribe(slug, lang, true)); }
    catch (e) { console.error('[push] client', e); setErr(true); }
    finally { setBusy(false); }
  }

  if (state === 'loading' || state === 'unsupported' || state === 'denied') return null;

  if (state === 'granted') return <p className="remDone">🔔 {t('remDone')}</p>;

  return (
    <div className="pushBox remBox" role="status">
      <span className="pushIco" aria-hidden="true">🔔</span>
      <div className="pushT">
        <b>{t('remT')}</b>
        {state === 'needInstall' ? (
          <>
            <small>{t('remIos')}</small>
            <IosSteps />
          </>
        ) : (
          <>
            <small>{err ? t('remErr') : t('remP')}</small>
            <div className="pushBtns">
              <button type="button" className="btnSm pushOn" disabled={busy} onClick={enable}>{t('remOn')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
