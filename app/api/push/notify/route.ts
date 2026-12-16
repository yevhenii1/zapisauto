import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendToShop } from '@/lib/push';
import type { Lang } from '@/lib/types';

export const runtime = 'nodejs';

// POST /api/push/notify — сюди Supabase (Database Webhooks) надсилає кожен новий рядок
// у таблицях messages і bookings. Звідси власнику летить push на телефон.
// Доступ лише з правильним секретом у заголовку x-webhook-secret.

type Row = Record<string, unknown>;
interface Hook { type: 'INSERT' | 'UPDATE' | 'DELETE'; table: string; record: Row | null; old_record: Row | null }

const T = {
  newBooking: { pl: '📅 Nowa rezerwacja', uk: '📅 Новий запис', ru: '📅 Новая запись' },
  cancelled: { pl: '❌ Klient odwołał wizytę', uk: '❌ Клієнт скасував запис', ru: '❌ Клиент отменил запись' },
} as const;
const LOCALE: Record<Lang, string> = { pl: 'pl-PL', uk: 'uk-UA', ru: 'ru-RU' };

function secretOk(req: Request) {
  const expected = process.env.PUSH_WEBHOOK_SECRET ?? '';
  const got = req.headers.get('x-webhook-secret') ?? '';
  if (!expected || got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

const cut = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export async function POST(req: Request) {
  if (!secretOk(req)) return NextResponse.json({ error: 'forbidden' }, { status: 401 });
  const hook = (await req.json().catch(() => null)) as Hook | null;
  if (!hook?.record) return NextResponse.json({ ok: true, skipped: 'empty' });
  const r = hook.record;

  try {
    // 💬 Нове повідомлення від клієнта → власнику
    if (hook.table === 'messages' && hook.type === 'INSERT' && r.sender === 'client') {
      const { data: conv } = await createAdminClient().from('conversations')
        .select('id, shop_id, client_name').eq('id', r.conversation_id as string).maybeSingle();
      if (!conv) return NextResponse.json({ ok: true, skipped: 'no conversation' });
      const res = await sendToShop(conv.shop_id, () => ({
        title: `💬 ${conv.client_name}`,
        body: cut(String(r.body ?? '')),
        url: `/admin?chat=${conv.id}`,
        tag: `chat-${conv.id}`,           // кілька повідомлень з однієї розмови — одне сповіщення
      }));
      return NextResponse.json({ ok: true, ...res });
    }

    // 📅 Новий онлайн-запис або ❌ скасування клієнтом → власнику
    if (hook.table === 'bookings') {
      const isNew = hook.type === 'INSERT' && r.source === 'online' && r.status === 'confirmed';
      const isCancel = hook.type === 'UPDATE' && r.status === 'cancelled' && r.cancelled_by === 'client'
        && hook.old_record?.status !== 'cancelled';
      if (!isNew && !isCancel) return NextResponse.json({ ok: true, skipped: 'not interesting' });

      const { data: shop } = await createAdminClient().from('shops')
        .select('id, timezone').eq('id', r.shop_id as string).maybeSingle();
      if (!shop) return NextResponse.json({ ok: true, skipped: 'no shop' });

      const start = new Date(String(r.starts_at));
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: shop.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(start);
      const res = await sendToShop(shop.id, (lang) => {
        const when = new Intl.DateTimeFormat(LOCALE[lang], {
          timeZone: shop.timezone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
        }).format(start);
        return {
          title: (isNew ? T.newBooking : T.cancelled)[lang],
          body: `${r.service_name} · ${when} · ${r.customer_name}`,
          url: `/admin?day=${day}`,
          tag: `booking-${r.id}`,
        };
      });
      return NextResponse.json({ ok: true, ...res });
    }

    return NextResponse.json({ ok: true, skipped: 'other table' });
  } catch (e) {
    console.error('[push] notify', e);
    // Текст помилки видно в Supabase (net._http_response) — без ключів, лише опис, напр. "VAPID keys are not set"
    return NextResponse.json({ error: 'send', detail: cut(String((e as Error)?.message ?? e), 200) }, { status: 500 });
  }
}