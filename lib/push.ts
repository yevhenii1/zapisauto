import webpush from 'web-push';
import { createAdminClient } from '@/lib/supabase/admin';

// Надсилання push-сповіщень. ЛИШЕ сервер: використовує приватний ключ VAPID і секретний ключ Supabase.

export interface PushPayload { title: string; body: string; url: string; tag?: string; icon?: string }
interface Sub { id: string; endpoint: string; p256dh: string; auth: string }

let ready = false;
function setup() {
  if (ready) return;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) throw new Error('VAPID keys are not set');
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@zapisauto.pl', pub, priv);
  ready = true;
}

// Надіслати на всі пристрої. Підписки, які телефон уже відкликав (404/410), видаляємо з бази
export async function sendToSubs(subs: Sub[], payload: PushPayload) {
  if (!subs.length) return { sent: 0, failed: 0 };
  setup();
  const body = JSON.stringify(payload);
  const dead: string[] = [];
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body,
        { TTL: 60 * 60 * 24, urgency: 'high' });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) dead.push(s.id);
      else console.error('[push] send error', code, (e as Error).message);
    }
  }));
  if (dead.length) await createAdminClient().from('push_subscriptions').delete().in('id', dead);
  return { sent, failed: subs.length - sent };
}

// Усі пристрої власника цього СТО
export async function sendToShop(shopId: string, payload: PushPayload) {
  const { data } = await createAdminClient().from('push_subscriptions')
    .select('id, endpoint, p256dh, auth').eq('shop_id', shopId);
  return sendToSubs((data ?? []) as Sub[], payload);
}
