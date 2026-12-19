// web-push — бібліотека CommonJS без default-експорту, тому беремо потрібні функції за назвою
import { sendNotification, setVapidDetails } from 'web-push';
import { createAdminClient } from '@/lib/supabase/admin';
import type { Lang } from '@/lib/types';

// Надсилання push-сповіщень. ЛИШЕ сервер: використовує приватний ключ VAPID і секретний ключ Supabase.

export interface PushPayload { title: string; body: string; url: string; tag?: string; icon?: string }
interface Sub { id: string; endpoint: string; p256dh: string; auth: string; lang: Lang }

let ready = false;
function setup() {
  if (ready) return;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) throw new Error('VAPID keys are not set');
  setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:admin@zapisauto.pl', pub, priv);
  ready = true;
}

type SubTable = 'push_subscriptions' | 'client_push';

// Надіслати на всі пристрої, кожному — його мовою. Підписки, які телефон уже відкликав (404/410), видаляємо
export async function sendToSubs(subs: Sub[], build: (lang: Lang) => PushPayload, table: SubTable = 'push_subscriptions') {
  if (!subs.length) return { sent: 0, failed: 0 };
  setup();
  const dead: string[] = [];
  let sent = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(build(s.lang ?? 'pl')), { TTL: 60 * 60 * 24, urgency: 'high' });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) dead.push(s.id);
      else console.error('[push] send error', code, (e as Error).message);
    }
  }));
  if (dead.length) await createAdminClient().from(table).delete().in('id', dead);
  return { sent, failed: subs.length - sent };
}

// Усі пристрої власника цього СТО
export async function sendToShop(shopId: string, build: (lang: Lang) => PushPayload) {
  const { data } = await createAdminClient().from('push_subscriptions')
    .select('id, endpoint, p256dh, auth, lang').eq('shop_id', shopId);
  return sendToSubs((data ?? []) as Sub[], build);
}

// Пристрої клієнта: за записом і/або розмовою. Один телефон може бути прив'язаний до обох —
// тоді надсилаємо йому лише одне сповіщення
export async function sendToClient(target: { bookingId?: string | null; conversationId?: string | null },
                                   build: (lang: Lang) => PushPayload) {
  const or = [
    target.bookingId ? `booking_id.eq.${target.bookingId}` : null,
    target.conversationId ? `conversation_id.eq.${target.conversationId}` : null,
  ].filter(Boolean).join(',');
  if (!or) return { sent: 0, failed: 0 };
  const { data } = await createAdminClient().from('client_push')
    .select('id, endpoint, p256dh, auth, lang').or(or);
  const seen = new Set<string>();
  const subs = ((data ?? []) as Sub[]).filter((s) => !seen.has(s.endpoint) && !!seen.add(s.endpoint));
  return sendToSubs(subs, build, 'client_push');
}
