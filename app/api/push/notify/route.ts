import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendToClient, sendToShop } from '@/lib/push';
import type { Lang } from '@/lib/types';

export const runtime = 'nodejs';

// POST /api/push/notify — сюди база (тригери з міграцій 009 і 010) надсилає події.
//   власнику: 💬 повідомлення клієнта · 📅 новий онлайн-запис · ❌ клієнт скасував
//   клієнту:  💬 відповідь СТО · ❌ СТО скасувало · ⏰ нагадування (за день і за годину)
// Доступ лише з правильним секретом у заголовку x-webhook-secret.

type Row = Record<string, unknown>;
interface Hook {
  type: 'INSERT' | 'UPDATE' | 'DELETE' | 'REMINDER';
  table: string;
  kind?: 'day' | 'hour';
  record: Row | null;
  old_record: Row | null;
}
type L3 = Record<Lang, string>;

const T = {
  newBooking: { pl: '📅 Nowa rezerwacja', uk: '📅 Новий запис', ru: '📅 Новая запись' },
  cancelled: { pl: '❌ Klient odwołał wizytę', uk: '❌ Клієнт скасував запис', ru: '❌ Клиент отменил запись' },
  shopCancelled: { pl: '❌ Wizyta odwołana', uk: '❌ Візит скасовано', ru: '❌ Визит отменён' },
  remindDay: { pl: '⏰ Jutro wizyta', uk: '⏰ Завтра візит', ru: '⏰ Завтра визит' },
  remindHour: { pl: '⏰ Wizyta za godzinę', uk: '⏰ Візит за годину', ru: '⏰ Визит через час' },
  shopCancelledP: { pl: 'Zadzwoń lub zarezerwuj inny termin.', uk: 'Зателефонуйте або запишіться на інший час.', ru: 'Позвоните или запишитесь на другое время.' },
} satisfies Record<string, L3>;
const LOCALE: Record<Lang, string> = { pl: 'pl-PL', uk: 'uk-UA', ru: 'ru-RU' };

function secretOk(req: Request) {
  const expected = process.env.PUSH_WEBHOOK_SECRET ?? '';
  const got = req.headers.get('x-webhook-secret') ?? '';
  if (!expected || got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

const cut = (s: string, n = 120) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// «пт, 19 гру, 10:00» або лише «10:00» — у часовому поясі СТО, мовою отримувача
function when(iso: string, tz: string, lang: Lang, timeOnly = false) {
  return new Intl.DateTimeFormat(LOCALE[lang], timeOnly
    ? { timeZone: tz, hour: '2-digit', minute: '2-digit' }
    : { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
  ).format(new Date(iso));
}

async function loadShop(id: string) {
  const { data } = await createAdminClient().from('shops')
    .select('id, name, slug, timezone, address').eq('id', id).maybeSingle();
  return data;
}

export async function POST(req: Request) {
  if (!secretOk(req)) return NextResponse.json({ error: 'forbidden' }, { status: 401 });
  const hook = (await req.json().catch(() => null)) as Hook | null;
  if (!hook?.record) return NextResponse.json({ ok: true, skipped: 'empty' });
  const r = hook.record;

  try {
    // ===== Повідомлення в чаті =====
    if (hook.table === 'messages' && hook.type === 'INSERT') {
      const { data: conv } = await createAdminClient().from('conversations')
        .select('id, shop_id, client_name, booking_id').eq('id', r.conversation_id as string).maybeSingle();
      if (!conv) return NextResponse.json({ ok: true, skipped: 'no conversation' });

      // 💬 клієнт → власнику
      if (r.sender === 'client') {
        const res = await sendToShop(conv.shop_id, () => ({
          title: `💬 ${conv.client_name}`,
          body: cut(String(r.body ?? '')),
          url: `/admin?chat=${conv.id}`,
          tag: `chat-${conv.id}`,           // кілька повідомлень з однієї розмови — одне сповіщення
        }));
        return NextResponse.json({ ok: true, ...res });
      }

      // 💬 СТО → клієнту. Відкриваємо чат на сторінці візиту (якщо розмова про запис) або на сторінці СТО
      if (r.sender === 'shop') {
        const shop = await loadShop(conv.shop_id);
        if (!shop) return NextResponse.json({ ok: true, skipped: 'no shop' });
        let page = `/${shop.slug}`;
        if (conv.booking_id) {
          const { data: b } = await createAdminClient().from('bookings')
            .select('cancel_token').eq('id', conv.booking_id).maybeSingle();
          if (b) page = `/${shop.slug}/v/${b.cancel_token}`;
        }
        const res = await sendToClient({ conversationId: conv.id, bookingId: conv.booking_id }, () => ({
          title: `💬 ${shop.name}`,
          body: cut(String(r.body ?? '')),
          url: `${page}?chat=1`,
          tag: `cchat-${conv.id}`,
        }));
        return NextResponse.json({ ok: true, ...res });
      }
      return NextResponse.json({ ok: true, skipped: 'sender' });
    }

    if (hook.table !== 'bookings') return NextResponse.json({ ok: true, skipped: 'other table' });

    const shop = await loadShop(r.shop_id as string);
    if (!shop) return NextResponse.json({ ok: true, skipped: 'no shop' });
    const startsAt = String(r.starts_at);
    const visitUrl = `/${shop.slug}/v/${r.cancel_token}`;

    // ===== ⏰ Нагадування клієнту =====
    if (hook.type === 'REMINDER') {
      if (r.status !== 'confirmed') return NextResponse.json({ ok: true, skipped: 'not confirmed' });
      const day = hook.kind === 'day';
      const res = await sendToClient({ bookingId: r.id as string }, (lang) => ({
        title: `${(day ? T.remindDay : T.remindHour)[lang]} · ${shop.name}`,
        body: [r.service_name, when(startsAt, shop.timezone, lang, true), shop.address].filter(Boolean).join(' · '),
        url: visitUrl,
        tag: `remind-${r.id}`,
      }));
      return NextResponse.json({ ok: true, ...res });
    }

    // ===== ❌ СТО скасувало → клієнту =====
    const shopCancel = hook.type === 'UPDATE' && r.status === 'cancelled' && r.cancelled_by === 'shop'
      && hook.old_record?.status !== 'cancelled';
    if (shopCancel) {
      const res = await sendToClient({ bookingId: r.id as string }, (lang) => ({
        title: `${T.shopCancelled[lang]} · ${shop.name}`,
        body: `${r.service_name} · ${when(startsAt, shop.timezone, lang)}. ${T.shopCancelledP[lang]}`,
        url: visitUrl,
        tag: `booking-${r.id}`,
      }));
      return NextResponse.json({ ok: true, ...res });
    }

    // ===== 📅 Новий онлайн-запис або ❌ скасування клієнтом → власнику =====
    const isNew = hook.type === 'INSERT' && r.source === 'online' && r.status === 'confirmed';
    const isCancel = hook.type === 'UPDATE' && r.status === 'cancelled' && r.cancelled_by === 'client'
      && hook.old_record?.status !== 'cancelled';
    if (!isNew && !isCancel) return NextResponse.json({ ok: true, skipped: 'not interesting' });

    const day = new Intl.DateTimeFormat('en-CA', { timeZone: shop.timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .format(new Date(startsAt));
    const res = await sendToShop(shop.id, (lang) => ({
      title: (isNew ? T.newBooking : T.cancelled)[lang],
      body: `${r.service_name} · ${when(startsAt, shop.timezone, lang)} · ${r.customer_name}`,
      url: `/admin?day=${day}`,
      tag: `booking-${r.id}`,
    }));
    return NextResponse.json({ ok: true, ...res });
  } catch (e) {
    console.error('[push] notify', e);
    // Текст помилки видно в Supabase (net._http_response) — без ключів, лише опис, напр. "VAPID keys are not set"
    return NextResponse.json({ error: 'send', detail: cut(String((e as Error)?.message ?? e), 200) }, { status: 500 });
  }
}
