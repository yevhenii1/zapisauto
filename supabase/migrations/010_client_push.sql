-- =====================================================================
-- ZapisAuto — міграція 010: push-сповіщення для КЛІЄНТІВ
--   💬 СТО відповіло в чаті
--   ❌ СТО скасувало запис
--   ⏰ нагадування: за день о 18:00 і за годину до візиту
--
-- Потрібна міграція 009 (pg_net і секрет push_webhook_secret у Vault).
-- Запускати ОДИН раз у Supabase → SQL Editor. Повторний запуск безпечний.
-- =====================================================================

-- Підписки клієнтів. Один телефон може стежити за кількома записами й розмовами,
-- тому рядок = (пристрій, запис) або (пристрій, розмова). Окремо від підписок власника,
-- щоб власник, який тестує свою сторінку з того самого телефона, нічого не зламав.
create table if not exists public.client_push (
  id              uuid primary key default gen_random_uuid(),
  endpoint        text not null,
  p256dh          text not null,
  auth            text not null,
  lang            text not null default 'pl' check (lang in ('pl', 'uk', 'ru')),
  booking_id      uuid references public.bookings(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  created_at      timestamptz not null default now(),
  check ((booking_id is not null) <> (conversation_id is not null))
);
create unique index if not exists client_push_ep_booking on public.client_push (endpoint, booking_id) where booking_id is not null;
create unique index if not exists client_push_ep_conv    on public.client_push (endpoint, conversation_id) where conversation_id is not null;
create index if not exists client_push_booking on public.client_push (booking_id) where booking_id is not null;
create index if not exists client_push_conv    on public.client_push (conversation_id) where conversation_id is not null;

-- Читати й писати напряму не може ніхто: лише через функцію нижче та сервер (секретний ключ)
alter table public.client_push enable row level security;

-- Позначки «нагадування вже надіслано»
alter table public.bookings add column if not exists reminded_day  boolean not null default false;
alter table public.bookings add column if not exists reminded_hour boolean not null default false;

-- Клієнт вмикає сповіщення: прив'язуємо пристрій до його майбутніх записів (токени з телефона)
-- і до його розмови з СТО. Повертає, до скількох записів/розмов прив'язали.
create or replace function public.client_push_subscribe(
  p_endpoint text, p_p256dh text, p_auth text, p_lang text, p_visits text[], p_chat text)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_n    int := 0;
  v_id   uuid;
  v_lang text := case when p_lang in ('pl', 'uk', 'ru') then p_lang else 'pl' end;
begin
  if p_endpoint is null or p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000
     or coalesce(char_length(p_p256dh), 0) not between 20 and 200
     or coalesce(char_length(p_auth), 0) not between 8 and 100 then
    raise exception 'invalid';
  end if;

  for v_id in
    select b.id from bookings b
    where b.cancel_token = any (coalesce(p_visits[1:10], '{}'::text[]))
      and b.status = 'confirmed' and b.starts_at > now()
  loop
    insert into client_push (endpoint, p256dh, auth, lang, booking_id)
    values (p_endpoint, p_p256dh, p_auth, v_lang, v_id)
    on conflict (endpoint, booking_id) where booking_id is not null
    do update set p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang;
    v_n := v_n + 1;
  end loop;

  if p_chat is not null then
    select c.id into v_id from conversations c where c.token = p_chat;
    if found then
      insert into client_push (endpoint, p256dh, auth, lang, conversation_id)
      values (p_endpoint, p_p256dh, p_auth, v_lang, v_id)
      on conflict (endpoint, conversation_id) where conversation_id is not null
      do update set p256dh = excluded.p256dh, auth = excluded.auth, lang = excluded.lang;
      v_n := v_n + 1;
    end if;
  end if;

  return v_n;
end;
$$;
revoke all on function public.client_push_subscribe(text, text, text, text, text[], text) from public;
grant execute on function public.client_push_subscribe(text, text, text, text, text[], text) to anon, authenticated;

-- 💬 СТО відповіло клієнту в чаті
drop trigger if exists push_on_shop_message on public.messages;
create trigger push_on_shop_message after insert on public.messages
for each row when (new.sender = 'shop') execute function public.push_notify();

-- ❌ СТО скасувало запис клієнта
drop trigger if exists push_on_shop_cancel on public.bookings;
create trigger push_on_shop_cancel after update on public.bookings
for each row when (new.status = 'cancelled' and old.status <> 'cancelled' and new.cancelled_by = 'shop')
execute function public.push_notify();

-- ⏰ Нагадування. Запускається кожні 5 хвилин (pg_cron нижче).
--   день:   напередодні о 18:00 за часом СТО (якщо записався раніше за цей момент)
--   година: за 60 хв до візиту (якщо записався більш ніж за 1,5 год до візиту)
-- Лише для записів, на які клієнт увімкнув сповіщення.
create or replace function public.push_reminders()
returns int language plpgsql security definer set search_path = public, extensions as $$
declare
  v_secret text;
  v_url    text := 'https://zapisauto.vercel.app/api/push/notify';   -- адреса сайту (змінити, якщо буде свій домен)
  v_n      int := 0;
  r        record;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_webhook_secret' limit 1;
  if v_secret is null then return 0; end if;

  for r in
    with due as (
      select b.id, 'day'::text as kind
      from bookings b join shops s on s.id = b.shop_id
      cross join lateral (
        select (((b.starts_at at time zone s.timezone)::date - 1) + time '18:00') at time zone s.timezone as at
      ) t
      where b.status = 'confirmed' and not b.reminded_day
        and now() >= t.at and now() < t.at + interval '6 hours'
        and now() < b.starts_at - interval '3 hours'
        and b.created_at < t.at
        and exists (select 1 from client_push p where p.booking_id = b.id)
      union all
      select b.id, 'hour'
      from bookings b
      where b.status = 'confirmed' and not b.reminded_hour
        and now() >= b.starts_at - interval '60 minutes'
        and now() <  b.starts_at - interval '10 minutes'
        and b.created_at < b.starts_at - interval '90 minutes'
        and exists (select 1 from client_push p where p.booking_id = b.id)
    )
    select d.kind, b.* from due d join bookings b on b.id = d.id
  loop
    if r.kind = 'day' then
      update bookings set reminded_day = true where id = r.id;
    else
      update bookings set reminded_hour = true where id = r.id;
    end if;
    begin
      perform net.http_post(
        url     := v_url,
        body    := jsonb_build_object('type', 'REMINDER', 'table', 'bookings', 'kind', r.kind,
                                      'record', (to_jsonb(r) - 'kind'), 'old_record', null),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
        timeout_milliseconds := 5000
      );
      v_n := v_n + 1;
    exception when others then
      raise warning 'push_reminders: %', sqlerrm;
    end;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.push_reminders() from public, anon, authenticated;

-- Планувальник: кожні 5 хвилин. Якщо рядок нижче дає помилку про pg_cron —
-- увімкніть його: Supabase → Integrations → Cron → Enable, і запустіть файл ще раз.
create extension if not exists pg_cron;
select cron.schedule('zapisauto-push-reminders', '*/5 * * * *', 'select public.push_reminders()');
