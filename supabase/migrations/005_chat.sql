-- =====================================================================
-- ZapisAuto — міграція 005: чат клієнта з СТО
-- Запускати ОДИН раз у Supabase → SQL Editor. Повторний запуск безпечний.
-- Дані майстерень і записів не чіпає.
--
-- Як це влаштовано:
--  • розмова (conversations) — одна на клієнта; може бути прив'язана до запису;
--  • клієнт не має акаунта: він має таємний token розмови (зберігається в його браузері)
--    і працює лише через функції chat_* нижче;
--  • власник бачить розмови свого СТО (RLS) і пише через owner_chat_*.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Таблиці
-- ---------------------------------------------------------------------
create table if not exists public.conversations (
  id              uuid primary key default gen_random_uuid(),
  shop_id         uuid not null references public.shops(id) on delete cascade,
  booking_id      uuid references public.bookings(id) on delete set null,
  token           text not null unique default replace(gen_random_uuid()::text, '-', ''),
  client_name     text not null check (char_length(client_name) between 2 and 80),
  client_phone    text not null check (char_length(client_phone) between 9 and 20),
  lang            text not null default 'pl' check (lang in ('pl', 'uk', 'ru')),
  last_message_at timestamptz not null default now(),
  last_preview    text,
  last_from       text check (last_from in ('client', 'shop')),
  unread_owner    int not null default 0,
  unread_client   int not null default 0,
  created_at      timestamptz not null default now()
);
create index if not exists conversations_shop on public.conversations (shop_id, last_message_at desc);
-- одна розмова на запис
create unique index if not exists conversations_booking on public.conversations (booking_id) where booking_id is not null;

create table if not exists public.messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  shop_id         uuid not null references public.shops(id) on delete cascade,  -- для швидкого фільтра й Realtime
  sender          text not null check (sender in ('client', 'shop')),
  body            text not null check (char_length(body) between 1 and 1000),
  created_at      timestamptz not null default now()
);
create index if not exists messages_conv on public.messages (conversation_id, created_at);

-- Власник лише читає свої розмови. Писати — тільки через функції нижче
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
drop policy if exists "conv owner read" on public.conversations;
create policy "conv owner read" on public.conversations for select using (public.is_owner(shop_id));
drop policy if exists "msg owner read" on public.messages;
create policy "msg owner read" on public.messages for select using (public.is_owner(shop_id));

-- ---------------------------------------------------------------------
-- 2. Внутрішня функція: додати повідомлення й оновити розмову
-- ---------------------------------------------------------------------
create or replace function public._chat_post(p_conv uuid, p_sender text, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare v_body text := trim(p_body); v_shop uuid;
begin
  if v_body is null or char_length(v_body) = 0 then raise exception 'empty'; end if;
  if char_length(v_body) > 1000 then raise exception 'too_long'; end if;
  select shop_id into v_shop from conversations where id = p_conv;
  insert into messages (conversation_id, shop_id, sender, body) values (p_conv, v_shop, p_sender, v_body);
  update conversations set
    last_message_at = now(),
    last_preview    = left(v_body, 120),
    last_from       = p_sender,
    unread_owner    = unread_owner  + case when p_sender = 'client' then 1 else 0 end,
    unread_client   = unread_client + case when p_sender = 'shop'   then 1 else 0 end
  where id = p_conv;
end;
$$;
revoke all on function public._chat_post(uuid, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Функції для клієнта (без входу, за токеном)
-- ---------------------------------------------------------------------

-- Перше повідомлення зі сторінки запису: створює розмову, повертає токен
create or replace function public.chat_start(p_slug text, p_name text, p_phone text, p_lang text, p_body text)
returns text language plpgsql security definer set search_path = public as $$
declare v_shop uuid; v_conv uuid; v_token text;
begin
  select id into v_shop from shops where slug = lower(p_slug);
  if v_shop is null then raise exception 'not_found'; end if;
  -- захист від спаму: не більше 30 нових розмов на СТО за годину
  if (select count(*) from conversations where shop_id = v_shop and created_at > now() - interval '1 hour') >= 30 then
    raise exception 'rate';
  end if;
  insert into conversations (shop_id, client_name, client_phone, lang)
  values (v_shop, trim(p_name), trim(p_phone), coalesce(nullif(p_lang, ''), 'pl'))
  returning id, token into v_conv, v_token;
  perform _chat_post(v_conv, 'client', p_body);
  return v_token;
end;
$$;

-- Чат зі сторінки «Ваш візит»: знаходить або створює розмову для цього запису
create or replace function public.chat_open_visit(p_visit text)
returns text language plpgsql security definer set search_path = public as $$
declare b bookings; v_token text;
begin
  select * into b from bookings where cancel_token = p_visit;
  if b.id is null then raise exception 'not_found'; end if;
  select token into v_token from conversations where booking_id = b.id;
  if v_token is null then
    insert into conversations (shop_id, booking_id, client_name, client_phone, lang)
    values (b.shop_id, b.id, b.customer_name, b.customer_phone, b.lang)
    returning token into v_token;
  end if;
  return v_token;
end;
$$;

-- Клієнт, який уже писав, потім записався — прив'язуємо розмову до запису
create or replace function public.chat_link_booking(p_token text, p_visit text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update conversations c set booking_id = b.id
  from bookings b
  where c.token = p_token and b.cancel_token = p_visit and b.shop_id = c.shop_id
    and c.booking_id is null
    and not exists (select 1 from conversations x where x.booking_id = b.id);
end;
$$;

-- Нове повідомлення від клієнта
create or replace function public.chat_send(p_token text, p_body text)
returns void language plpgsql security definer set search_path = public as $$
declare v_conv uuid;
begin
  select id into v_conv from conversations where token = p_token;
  if v_conv is null then raise exception 'not_found'; end if;
  -- захист від спаму: 8 повідомлень за хвилину, 100 за добу
  if (select count(*) from messages where conversation_id = v_conv and sender = 'client'
      and created_at > now() - interval '1 minute') >= 8
  or (select count(*) from messages where conversation_id = v_conv and sender = 'client'
      and created_at > now() - interval '1 day') >= 100 then
    raise exception 'rate';
  end if;
  perform _chat_post(v_conv, 'client', p_body);
end;
$$;

-- Розмова для клієнта: СТО, запис, повідомлення. Відкриття позначає відповіді СТО як прочитані
create or replace function public.chat_get(p_token text)
returns json language plpgsql security definer set search_path = public as $$
declare c conversations; v json;
begin
  select * into c from conversations where token = p_token;
  if c.id is null then raise exception 'not_found'; end if;
  select json_build_object(
    'shop', json_build_object('slug', s.slug, 'name', s.name, 'logo_url', s.logo_url, 'phone', s.phone,
                              'primary_color', s.primary_color, 'bg_color', s.bg_color),
    'booking', (select json_build_object('service_name', b.service_name, 'starts_at', b.starts_at, 'status', b.status)
                from bookings b where b.id = c.booking_id),
    'client_name', c.client_name,
    'messages', coalesce((select json_agg(json_build_object('sender', m.sender, 'body', m.body, 'at', m.created_at) order by m.created_at)
                          from (select * from messages where conversation_id = c.id order by created_at desc limit 200) m), '[]'::json)
  ) into v
  from shops s where s.id = c.shop_id;
  if c.unread_client > 0 then update conversations set unread_client = 0 where id = c.id; end if;
  return v;
end;
$$;

-- Лише кількість нових відповідей (для цифри на кнопці, коли чат закритий)
create or replace function public.chat_unread(p_token text)
returns int language sql stable security definer set search_path = public as $$
  select coalesce((select unread_client from conversations where token = p_token), 0);
$$;

-- ---------------------------------------------------------------------
-- 4. Функції для власника
-- ---------------------------------------------------------------------
create or replace function public.owner_chat_send(p_conv uuid, p_body text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from conversations where id = p_conv and public.is_owner(shop_id)) then
    raise exception 'forbidden';
  end if;
  perform _chat_post(p_conv, 'shop', p_body);
end;
$$;

create or replace function public.owner_chat_read(p_conv uuid)
returns void language sql security definer set search_path = public as $$
  update conversations set unread_owner = 0 where id = p_conv and public.is_owner(shop_id) and unread_owner > 0;
$$;

-- Відкрити чат із картки запису: створює розмову, якщо її ще немає.
-- Лише для онлайн-записів: клієнт, записаний по телефону, не має сторінки «Ваш візит» і відповіді не побачить
create or replace function public.owner_chat_for_booking(p_booking uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare b bookings; v_id uuid;
begin
  select * into b from bookings where id = p_booking;
  if b.id is null or not public.is_owner(b.shop_id) then raise exception 'forbidden'; end if;
  if b.source <> 'online' then raise exception 'no_chat'; end if;
  select id into v_id from conversations where booking_id = b.id;
  if v_id is null then
    insert into conversations (shop_id, booking_id, client_name, client_phone, lang)
    values (b.shop_id, b.id, b.customer_name, b.customer_phone, b.lang)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Права
-- ---------------------------------------------------------------------
revoke all on function public.chat_start(text, text, text, text, text) from public;
revoke all on function public.chat_open_visit(text)                    from public;
revoke all on function public.chat_link_booking(text, text)            from public;
revoke all on function public.chat_send(text, text)                    from public;
revoke all on function public.chat_get(text)                           from public;
revoke all on function public.chat_unread(text)                        from public;
revoke all on function public.owner_chat_send(uuid, text)              from public;
revoke all on function public.owner_chat_read(uuid)                    from public;
revoke all on function public.owner_chat_for_booking(uuid)             from public;

grant execute on function public.chat_start(text, text, text, text, text) to anon, authenticated;
grant execute on function public.chat_open_visit(text)                    to anon, authenticated;
grant execute on function public.chat_link_booking(text, text)            to anon, authenticated;
grant execute on function public.chat_send(text, text)                    to anon, authenticated;
grant execute on function public.chat_get(text)                           to anon, authenticated;
grant execute on function public.chat_unread(text)                        to anon, authenticated;
grant execute on function public.owner_chat_send(uuid, text)              to authenticated;
grant execute on function public.owner_chat_read(uuid)                    to authenticated;
grant execute on function public.owner_chat_for_booking(uuid)             to authenticated;

-- ---------------------------------------------------------------------
-- 6. Realtime: панель власника отримує нові повідомлення миттєво
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages') then
      alter publication supabase_realtime add table public.messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'conversations') then
      alter publication supabase_realtime add table public.conversations;
    end if;
  end if;
end $$;
