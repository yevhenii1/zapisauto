'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { useLang } from '@/lib/i18n';
import { useShop } from '../ShopContext';

type State = 'loading' | 'hidden' | 'ios' | 'denied' | 'off' | 'on' | 'justOn';
const DISMISS_KEY = 'zapisauto-push-later';
const DISMISS_DAYS = 7;

// Публічний ключ VAPID: з base64url у байти (так вимагає PushManager)
function keyBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

// Плашка «Увімкнути сповіщення» вгорі панелі. Зникає, коли сповіщення увімкнені
export function PushBanner() {
  const shop = useShop();
  const t = useAdminT();
  const { lang } = useLang();
  const [state, setState] = useState<State>('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function save(sub: PushSubscription) {
    const j = sub.toJSON();
    const { error } = await createClient().rpc('owner_push_subscribe', {
      p_shop: shop.id, p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_ua: navigator.userAgent,
      p_lang: lang,   // сповіщення приходитимуть мовою панелі
    });
    if (error) throw error;
  }

  useEffect(() => {
    (async () => {
      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      // iPhone поза головним екраном: пояснює InstallBanner, тут нічого не показуємо
      if (isIos() && !isStandalone()) { setState('hidden'); return; }
      if (!supported) { setState('hidden'); return; }
      const reg = await navigator.serviceWorker.register('/sw.js');
      const sub = await reg.pushManager.getSubscription();
      if (sub && Notification.permission === 'granted') {
        save(sub).catch(() => {});      // оновлюємо запис у базі (раптом його видалили)
        setState('on');
        return;
      }
      if (Notification.permission === 'denied') { setState('denied'); return; }
      try {
        const later = Number(localStorage.getItem(DISMISS_KEY) || 0);
        if (later > Date.now()) { setState('hidden'); return; }
      } catch { /* ignore */ }
      setState('off');
    })().catch(() => setState('hidden'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function enable() {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState(perm === 'denied' ? 'denied' : 'off'); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
      });
      await save(sub);
      setState('justOn');
    } catch (e) {
      console.error('[push] enable', e);
      setMsg(t('pushErr'));
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    const res = await fetch('/api/push/test', { method: 'POST' }).then((r) => r.json()).catch(() => ({ error: 'net' }));
    setBusy(false);
    setMsg(res.sent > 0 ? t('pushTestSent') : t('pushErr'));
  }

  function later() {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_DAYS * 864e5)); } catch { /* ignore */ }
    setState('hidden');
  }

  if (state === 'loading' || state === 'hidden' || state === 'on') return null;

  return (
    <div className="pushBox" role="status">
      <span className="pushIco" aria-hidden="true">🔔</span>
      <div className="pushT">
        {state === 'justOn' ? (
          <>
            <b>{t('pushDone')}</b>
            {msg && <small>{msg}</small>}
            <div className="pushBtns">
              <button type="button" className="btnSm" disabled={busy} onClick={test}>{t('pushTest')}</button>
              <button type="button" className="btnSm" onClick={() => setState('on')}>OK</button>
            </div>
          </>
        ) : state === 'ios' ? (
          <>
            <b>{t('pushT')}</b>
            <small>{t('pushIos')}</small>
            <div className="pushBtns"><button type="button" className="btnSm" onClick={later}>{t('pushLater')}</button></div>
          </>
        ) : state === 'denied' ? (
          <>
            <b>{t('pushT')}</b>
            <small>{t('pushDenied')}</small>
          </>
        ) : (
          <>
            <b>{t('pushT')}</b>
            <small>{msg ?? t('pushP')}</small>
            <div className="pushBtns">
              <button type="button" className="btnSm pushOn" disabled={busy} onClick={enable}>
                {busy ? t('pushBusy') : t('pushOn')}
              </button>
              <button type="button" className="btnSm" onClick={later}>{t('pushLater')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}