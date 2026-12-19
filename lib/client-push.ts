'use client';
import { createClient } from '@/lib/supabase/client';
import { getVisitTokens } from '@/lib/visits';
import { getChatToken } from '@/lib/chat-storage';
import { isIos, isStandalone } from '@/lib/use-install';
import type { Lang } from '@/lib/types';

// Push-сповіщення для клієнта СТО: нагадування про візит, відповіді в чаті, скасування.
// Пристрій прив'язується до токенів, які вже лежать на телефоні: записи (visits) і розмова (chat).

export type ClientPushState =
  | 'unsupported'   // браузер не вміє push
  | 'needInstall'   // iPhone: спершу додати сторінку на початковий екран
  | 'default'       // ще не питали
  | 'granted'
  | 'denied';

export function clientPushState(): ClientPushState {
  if (typeof window === 'undefined') return 'unsupported';
  const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIos() && !isStandalone()) return 'needInstall';
  if (!ok) return 'unsupported';
  return Notification.permission === 'granted' ? 'granted' : Notification.permission === 'denied' ? 'denied' : 'default';
}

function keyBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// ask=true — показати системне питання «Дозволити сповіщення?» (лише після натискання кнопки!)
// ask=false — тихо прив'язати нові записи/розмову, якщо дозвіл уже є
export async function clientPushSubscribe(slug: string, lang: Lang, ask: boolean): Promise<ClientPushState> {
  const state = clientPushState();
  if (state === 'unsupported' || state === 'needInstall' || state === 'denied') return state;
  if (state === 'default') {
    if (!ask) return state;
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'default';
  }

  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!),
  });

  const visits = getVisitTokens(slug);
  const chat = getChatToken(slug);
  if (!visits.length && !chat) return 'granted';

  const j = sub.toJSON();
  const { error } = await createClient().rpc('client_push_subscribe', {
    p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_lang: lang,
    p_visits: visits, p_chat: chat,
  });
  if (error) throw error;
  return 'granted';
}
