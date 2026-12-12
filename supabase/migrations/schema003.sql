-- =====================================================================
-- ZapisAuto — схема бази (Supabase / Postgres 15+)
-- Запуск: Supabase → SQL Editor → New query → вставити весь файл → Run.
-- Файл можна запускати повторно лише на порожній базі.
-- =====================================================================

create extension if not exists btree_gist with schema extensions;

-- ---------------------------------------------------------------------
-- Майстерні
-- ---------------------------------------------------------------------
create table public.shops (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null references auth.users(id) on delete cascade,
  slug             text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,39}$' and slug not in ('admin', 'login', 'auth', 'api', 'app')),
  name             text not null check (char_length(name) between 2 and 80),
  address          text,
  phone            text,
  maps_url         text check (maps_url is null or maps_url ~ '^https://'),
  logo_url         text,
  primary_color    text not null default '#F2B705' check (primary_color ~ '^#[0-9A-Fa-f]{6}$'),
  bg_color         text check (bg_color is null or bg_color ~ '^#[0-9A-Fa-f]{6}$'),
  timezone         text not null default 'Europe/Warsaw',
  stations         int  not null default 1 check (stations between 1 and 10),
  buffer_min       int  not null default 0 check (buffer_min between 0 and 60),
  min_notice_hours int  not null default 2 check (min_notice_hours between 0 and 72),
  max_days_ahead   int  not null default 30 check (max_days_ahead between 1 and 90),
  plan             text not null default 'founder' check (plan in ('founder', 'basic', 'pro')),
  created_at       timestamptz not null default now()
);
create index on public.shops (owner_id);

-- ---------------------------------------------------------------------
-- Послуги
-- ---------------------------------------------------------------------
create table public.services (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references public.shops(id) on delete cascade,
  name         text not null check (char_length(name) between 2 and 80),
  duration_min int  not null check (duration_min between 10 and 480),
  price_from   numeric(8,2) check (price_from is null or price_from >= 0),
  asks_parts   boolean not null default false,   -- питати клієнта, чиї запчастини
  position     int  not null default 0,
  active       boolean not null default true,     -- false = приховано від клієнтів
  created_at   timestamptz not null default now()
);
create index on public.services (shop_id, position);

-- ---------------------------------------------------------------------
-- Графік: години по днях тижня (0 = неділя ... 6 = субота)
-- ---------------------------------------------------------------------
create table public.working_hours (
  shop_id uuid not null references public.shops(id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens   time not null,
  closes  time not null check (closes > opens),
  primary key (shop_id, weekday)
);

-- Вихідні дні або діапазони (відпустка, ремонт тощо)
create table public.days_off (
  id        uuid primary key default gen_random_uuid(),
  shop_id   uuid not null references public.shops(id) on delete cascade,
  date_from date not null,
  date_to   date not null check (date_to >= date_from),
  reason    text check (char_length(reason) <= 80)
);
create index on public.days_off (shop_id, date_from);

-- Державні свята, у які майстерня все ж працює
create table public.open_holidays (
  shop_id uuid not null references public.shops(id) on delete cascade,
  day     date not null,
  primary key (shop_id, day)
);

-- Блокування годин (обід, авто без запису, перерва)
create table public.time_blocks (
  id        uuid primary key default gen_random_uuid(),
  shop_id   uuid not null references public.shops(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at   timestamptz not null check (ends_at > starts_at),
  reason    text check (char_length(reason) <= 80)
);
create index on public.time_blocks (shop_id, starts_at);

-- ---------------------------------------------------------------------
-- Записи
-- ---------------------------------------------------------------------
create table public.bookings (
  id             uuid primary key default gen_random_uuid(),
  shop_id        uuid not null references public.shops(id) on delete cascade,
  service_id     uuid references public.services(id) on delete set null,
  service_name   text not null,                 -- назва на момент запису
  station        smallint not null default 1,
  starts_at      timestamptz not null,
  ends_at        timestamptz not null check (ends_at > starts_at),
  blocked_until  timestamptz not null check (blocked_until >= ends_at),  -- кінець + перерва
  customer_name  text not null check (char_length(customer_name) between 2 and 80),
  customer_phone text not null check (char_length(customer_phone) between 9 and 20),
  comment        text check (char_length(comment) <= 500),
  parts          text check (parts in ('shop', 'own')),
  lang           text not null default 'pl' check (lang in ('pl', 'uk', 'ru')),
  source         text not null default 'online' check (source in ('online', 'manual')),
  status         text not null default 'confirmed' check (status in ('confirmed', 'cancelled', 'no_show', 'done')),
  cancelled_by   text check (cancelled_by in ('client', 'shop')),
  cancel_token   text not null unique default replace(gen_random_uuid()::text, '-', ''),
  created_at     timestamptz not null default now(),
  -- База сама не дозволить два підтверджені записи на одну станцію одночасно
  constraint no_overlap exclude using gist (
    shop_id with =, station with =, tstzrange(starts_at, blocked_until) with &&
  ) where (status = 'confirmed')
);
create index on public.bookings (shop_id, starts_at);

-- =====================================================================
-- Допоміжні функції
-- =====================================================================

-- Чи це майстерня поточного користувача
create or replace function public.is_owner(p_shop uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from shops where id = p_shop and owner_id = (select auth.uid()));
$$;

-- Державні свята Польщі (з Wigilią 24.12 від 2025 року)
create or replace function public.is_pl_holiday(d date)
returns boolean language plpgsql immutable as $$
declare
  y int := extract(year from d);
  a int; b int; c int; dd int; e int; f int; g int; h int; i int; k int; l int; m int;
  easter date;
begin
  if to_char(d, 'MM-DD') in ('01-01','01-06','05-01','05-03','08-15','11-01','11-11','12-25','12-26')
     or (to_char(d, 'MM-DD') = '12-24' and y >= 2025) then
    return true;
  end if;
  a := y % 19; b := y / 100; c := y % 100; dd := b / 4; e := b % 4;
  f := (b + 8) / 25; g := (b - f + 1) / 3; h := (19*a + b - dd - g + 15) % 30;
  i := c / 4; k := c % 4; l := (32 + 2*e + 2*i - h - k) % 7; m := (a + 11*h + 22*l) / 451;
  easter := make_date(y, (h + l - 7*m + 114) / 31, ((h + l - 7*m + 114) % 31) + 1);
  return d in (easter, easter + 1, easter + 49, easter + 60);  -- Великдень, пн, Зелені свята, Боже Тіло
end;
$$;

-- Години роботи у конкретний день (null = зачинено)
create or replace function public.day_hours(p_shop uuid, p_day date, out opens time, out closes time)
language sql stable security definer set search_path = public as $$
  select w.opens, w.closes
  from working_hours w
  where w.shop_id = p_shop
    and w.weekday = extract(dow from p_day)
    and not exists (select 1 from days_off o where o.shop_id = p_shop and p_day between o.date_from and o.date_to)
    and (not public.is_pl_holiday(p_day)
         or exists (select 1 from open_holidays h where h.shop_id = p_shop and h.day = p_day));
$$;

-- Чи є вільна станція на проміжок [p_start, p_until)
create or replace function public.has_free_station(p_shop uuid, p_start timestamptz, p_end timestamptz, p_until timestamptz)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
           select 1 from time_blocks t
           where t.shop_id = p_shop and t.starts_at < p_end and t.ends_at > p_start)
     and (select count(distinct b.station) from bookings b
          where b.shop_id = p_shop and b.status = 'confirmed'
            and b.starts_at < p_until and b.blocked_until > p_start)
         < (select stations from shops where id = p_shop);
$$;

-- =====================================================================
-- Функції для сторінки клієнта (доступні без входу)
-- =====================================================================

-- Які дні відкриті (для календаря клієнта)
create or replace function public.get_open_days(p_shop uuid, p_from date, p_days int default 30)
returns table (day date, is_open boolean)
language sql stable security definer set search_path = public as $$
  select d::date, (select h.opens from public.day_hours(p_shop, d::date) h) is not null
  from generate_series(p_from, p_from + least(p_days, 90) - 1, interval '1 day') d;
$$;

-- Вільні години для послуги в конкретний день
create or replace function public.get_free_slots(p_shop uuid, p_service uuid, p_day date)
returns table (slot time, starts_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  v_shop shops;
  v_dur  int;
  v_open time; v_close time;
  v_t    time;
  v_s    timestamptz;
begin
  select * into v_shop from shops where id = p_shop;
  if not found then return; end if;
  select duration_min into v_dur from services where id = p_service and shop_id = p_shop and active;
  if not found then return; end if;
  if p_day > (now() at time zone v_shop.timezone)::date + v_shop.max_days_ahead then return; end if;

  select h.opens, h.closes into v_open, v_close from public.day_hours(p_shop, p_day) h;
  if v_open is null then return; end if;

  v_t := v_open;
  while v_t + make_interval(mins => v_dur) <= v_close and v_t >= v_open loop
    v_s := (p_day + v_t) at time zone v_shop.timezone;
    if v_s >= now() + make_interval(hours => v_shop.min_notice_hours)
       and public.has_free_station(p_shop, v_s, v_s + make_interval(mins => v_dur),
                                   v_s + make_interval(mins => v_dur + v_shop.buffer_min)) then
      slot := v_t; starts_at := v_s; return next;
    end if;
    exit when v_t + interval '30 minutes' < v_t;  -- захист від переходу через північ
    v_t := v_t + interval '30 minutes';
  end loop;
end;
$$;

-- Внутрішня функція: вставити запис на першу вільну станцію
create or replace function public._insert_booking(
  p_shop uuid, p_service uuid, p_starts_at timestamptz,
  p_name text, p_phone text, p_comment text, p_parts text, p_lang text, p_source text
) returns table (id uuid, cancel_token text)
language plpgsql security definer set search_path = public as $$
declare
  v_shop shops;
  v_svc  services;
  v_end  timestamptz;
  v_until timestamptz;
begin
  select * into v_shop from shops where shops.id = p_shop;
  if not found then raise exception 'shop_not_found'; end if;
  select * into v_svc from services where services.id = p_service and shop_id = p_shop;
  if not found then raise exception 'service_not_found'; end if;

  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'invalid_name'; end if;
  if char_length(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g')) < 9 then raise exception 'invalid_phone'; end if;
  if v_svc.asks_parts and coalesce(p_parts, '') not in ('shop', 'own') then raise exception 'parts_required'; end if;

  v_end   := p_starts_at + make_interval(mins => v_svc.duration_min);
  v_until := v_end + make_interval(mins => v_shop.buffer_min);

  if exists (select 1 from time_blocks t where t.shop_id = p_shop and t.starts_at < v_end and t.ends_at > p_starts_at) then
    raise exception 'slot_taken';
  end if;

  for st in 1..v_shop.stations loop
    begin
      return query
      insert into bookings (shop_id, service_id, service_name, station, starts_at, ends_at, blocked_until,
                            customer_name, customer_phone, comment, parts, lang, source)
      values (p_shop, p_service, v_svc.name, st, p_starts_at, v_end, v_until,
              trim(p_name), trim(p_phone), nullif(trim(coalesce(p_comment, '')), ''),
              case when v_svc.asks_parts then p_parts end,
              coalesce(nullif(p_lang, ''), 'pl'), p_source)
      returning bookings.id, bookings.cancel_token;
      return;
    exception when exclusion_violation then
      null;  -- станція зайнята, пробуємо наступну
    end;
  end loop;
  raise exception 'slot_taken';
end;
$$;
revoke all on function public._insert_booking(uuid, uuid, timestamptz, text, text, text, text, text, text) from public, anon, authenticated;

-- Запис клієнта онлайн: перевіряє графік, правила й вільність часу
create or replace function public.create_booking(
  p_shop uuid, p_service uuid, p_starts_at timestamptz,
  p_name text, p_phone text, p_comment text default null,
  p_parts text default null, p_lang text default 'pl'
) returns table (id uuid, cancel_token text)
language plpgsql security definer set search_path = public as $$
declare
  v_shop  shops;
  v_dur   int;
  v_local timestamp;
  v_open  time; v_close time;
begin
  select * into v_shop from shops where shops.id = p_shop;
  if not found then raise exception 'shop_not_found'; end if;
  select duration_min into v_dur from services where services.id = p_service and shop_id = p_shop and active;
  if not found then raise exception 'service_not_found'; end if;

  if p_starts_at < now() + make_interval(hours => v_shop.min_notice_hours)
     or p_starts_at > now() + make_interval(days => v_shop.max_days_ahead + 1) then
    raise exception 'time_out_of_range';
  end if;

  v_local := p_starts_at at time zone v_shop.timezone;
  select h.opens, h.closes into v_open, v_close from public.day_hours(p_shop, v_local::date) h;
  if v_open is null or v_local::time < v_open
     or (v_local + make_interval(mins => v_dur))::date <> v_local::date
     or (v_local + make_interval(mins => v_dur))::time > v_close then
    raise exception 'closed';
  end if;

  return query select * from public._insert_booking(p_shop, p_service, p_starts_at, p_name, p_phone,
                                                    left(p_comment, 500), p_parts, p_lang, 'online');
end;
$$;

-- Сторінка візиту за токеном (без входу)
create or replace function public.get_visit(p_token text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'id', b.id, 'status', b.status, 'cancelled_by', b.cancelled_by,
    'starts_at', b.starts_at, 'ends_at', b.ends_at,
    'service_name', b.service_name, 'parts', b.parts, 'comment', b.comment,
    'customer_name', b.customer_name, 'lang', b.lang,
    'can_cancel', b.status = 'confirmed' and b.starts_at > now() + make_interval(hours => s.min_notice_hours),
    'min_notice_hours', s.min_notice_hours,
    'shop', json_build_object('slug', s.slug, 'name', s.name, 'address', s.address, 'phone', s.phone,
                              'maps_url', s.maps_url, 'logo_url', s.logo_url,
                              'primary_color', s.primary_color, 'bg_color', s.bg_color, 'timezone', s.timezone))
  from bookings b join shops s on s.id = b.shop_id
  where b.cancel_token = p_token;
$$;

-- Скасування клієнтом за токеном
create or replace function public.cancel_visit(p_token text)
returns void language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  select b.starts_at > now() + make_interval(hours => s.min_notice_hours) into v_ok
  from bookings b join shops s on s.id = b.shop_id
  where b.cancel_token = p_token and b.status = 'confirmed';
  if v_ok is null then raise exception 'not_found'; end if;
  if not v_ok then raise exception 'too_late'; end if;
  update bookings set status = 'cancelled', cancelled_by = 'client'
  where cancel_token = p_token and status = 'confirmed';
end;
$$;

-- =====================================================================
-- Функції для власника (потрібен вхід)
-- =====================================================================

-- Ручний запис (клієнт подзвонив). Без обмежень «за N годин» і графіку.
create or replace function public.owner_create_booking(
  p_shop uuid, p_service uuid, p_starts_at timestamptz,
  p_name text, p_phone text, p_comment text default null, p_parts text default null
) returns table (id uuid, cancel_token text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner(p_shop) then raise exception 'forbidden'; end if;
  return query select * from public._insert_booking(p_shop, p_service, p_starts_at, p_name, p_phone,
                                                    left(p_comment, 500), p_parts, 'pl', 'manual');
end;
$$;

-- Графік за замовчуванням для нової майстерні: пн–пт 8–17, сб 8–14
create or replace function public.shop_defaults()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into working_hours (shop_id, weekday, opens, closes)
  select new.id, d, '08:00', case when d = 6 then '14:00'::time else '17:00'::time end
  from generate_series(1, 6) d;
  return new;
end;
$$;
create trigger shops_defaults after insert on public.shops
for each row execute function public.shop_defaults();

-- =====================================================================
-- Безпека (RLS)
-- =====================================================================
alter table public.shops         enable row level security;
alter table public.services      enable row level security;
alter table public.working_hours enable row level security;
alter table public.days_off      enable row level security;
alter table public.open_holidays enable row level security;
alter table public.time_blocks   enable row level security;
alter table public.bookings      enable row level security;

-- Майстерні: публічні дані читають усі, змінює лише власник
create policy "shops read"   on public.shops for select using (true);
create policy "shops insert" on public.shops for insert with check (owner_id = (select auth.uid()));
create policy "shops update" on public.shops for update using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

-- Послуги: активні бачать усі, власник бачить і змінює всі свої
create policy "services read"  on public.services for select using (active or public.is_owner(shop_id));
create policy "services write" on public.services for all
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));

-- Графік, вихідні, свята, блокування: лише власник
create policy "hours read"  on public.working_hours for select using (true);
create policy "hours write" on public.working_hours for all
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));
create policy "days_off owner" on public.days_off for all
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));
create policy "open_holidays owner" on public.open_holidays for all
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));
create policy "blocks owner" on public.time_blocks for all
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));

-- Записи: читає й змінює статус лише власник; створення — через функції вище
create policy "bookings read"   on public.bookings for select using (public.is_owner(shop_id));
create policy "bookings update" on public.bookings for update
  using (public.is_owner(shop_id)) with check (public.is_owner(shop_id));

-- Власник може змінювати лише статус запису, а не час чи дані клієнта
revoke update on public.bookings from anon, authenticated;
grant  update (status, cancelled_by) on public.bookings to authenticated;

-- Доступ до функцій
revoke execute on function public.has_free_station(uuid, timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function public.get_open_days(uuid, date, int)                                    to anon, authenticated;
grant execute on function public.get_free_slots(uuid, uuid, date)                                  to anon, authenticated;
grant execute on function public.create_booking(uuid, uuid, timestamptz, text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_visit(text)                                                   to anon, authenticated;
grant execute on function public.cancel_visit(text)                                                to anon, authenticated;
grant execute on function public.owner_create_booking(uuid, uuid, timestamptz, text, text, text, text) to authenticated;

-- =====================================================================
-- Логотипи: публічний бакет, кожен власник пише лише у свою папку <shop_id>/
-- =====================================================================
insert into storage.buckets (id, name, public) values ('logos', 'logos', true)
on conflict (id) do nothing;

create policy "logos owner write" on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and public.is_owner(((storage.foldername(name))[1])::uuid));
create policy "logos owner update" on storage.objects for update to authenticated
  using (bucket_id = 'logos' and public.is_owner(((storage.foldername(name))[1])::uuid));
create policy "logos owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and public.is_owner(((storage.foldername(name))[1])::uuid));
create policy "logos owner read" on storage.objects for select to authenticated
  using (bucket_id = 'logos' and public.is_owner(((storage.foldername(name))[1])::uuid));

-- =====================================================================
-- Брендинг і генерації ШІ (те саме, що migrations/003_branding.sql)
-- =====================================================================
-- ---------------------------------------------------------------------
-- 1. Нові поля майстерні
-- ---------------------------------------------------------------------
alter table public.shops
  add column if not exists business_type text not null default 'sto'
    check (business_type in ('sto', 'tires', 'wash', 'detailing', 'diagnostics')),
  add column if not exists city text
    check (city is null or char_length(city) between 2 and 60),
  add column if not exists cover_url text
    check (cover_url is null or cover_url ~ '^https://'),
  add column if not exists season text not null default 'off'
    check (season in ('off', 'auto', 'winter', 'spring', 'summer', 'autumn')),
  add column if not exists season_service_id uuid references public.services(id) on delete set null;

-- Місто для наявних майстерень беремо з адреси: «ul. Fordońska 120, 85-001 Bydgoszcz» → «Bydgoszcz»
update public.shops
set city = nullif(trim(regexp_replace(regexp_replace(address, '^.*,', ''), '^\s*\d{2}-\d{3}\s*', '')), '')
where city is null and address like '%,%';

-- ---------------------------------------------------------------------
-- 2. Тариф змінює лише адміністратор (не власник через браузер)
-- ---------------------------------------------------------------------
create or replace function public.shops_protect()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.plan := 'founder';
    else
      new.plan := old.plan;
      new.owner_id := old.owner_id;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists shops_protect on public.shops;
create trigger shops_protect before insert or update on public.shops
for each row execute function public.shops_protect();

-- ---------------------------------------------------------------------
-- 3. Генерації ШІ: історія, ліміти, параметри фонів (щоб не повторювати в одному місті)
-- ---------------------------------------------------------------------
create table if not exists public.ai_generations (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  kind        text not null check (kind in ('logo', 'background')),
  mode        text not null default 'generate' check (mode in ('generate', 'enhance')),
  status      text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  params      jsonb not null default '{}',   -- кузов, колір, ракурс, місце, сезон…
  city        text,                          -- місто майстерні на момент генерації (малими літерами)
  images      text[] not null default '{}',  -- шляхи файлів у бакеті branding
  cost_usd    numeric(8,4),
  error       text,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists ai_generations_shop on public.ai_generations (shop_id, created_at desc);
create index if not exists ai_generations_city on public.ai_generations (city, kind) where status = 'done';

alter table public.ai_generations enable row level security;
-- Власник бачить свої генерації. Додає їх лише функція нижче, змінює — лише сервер (service role)
drop policy if exists "ai read" on public.ai_generations;
create policy "ai read" on public.ai_generations for select using (public.is_owner(shop_id));

-- Ліміт на місяць для кожного виду (міняється тут)
create or replace function public.ai_quota(p_kind text)
returns int language sql immutable as $$
  select case p_kind when 'logo' then 3 when 'background' then 5 else 0 end;
$$;

-- Скільки використано цього місяця (за часом Варшави).
-- «Зависла» генерація старша за 10 хв не рахується
create or replace function public.ai_used(p_shop uuid, p_kind text)
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from ai_generations
  where shop_id = p_shop and kind = p_kind
    and created_at >= (date_trunc('month', now() at time zone 'Europe/Warsaw') at time zone 'Europe/Warsaw')
    and (status = 'done' or (status = 'pending' and created_at > now() - interval '10 minutes'));
$$;
revoke all on function public.ai_used(uuid, text) from public, anon, authenticated;

-- Для панелі: використано / ліміт
create or replace function public.ai_usage(p_shop uuid)
returns table (kind text, used int, quota int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_owner(p_shop) then raise exception 'forbidden'; end if;
  return query
    select k, public.ai_used(p_shop, k), public.ai_quota(k)
    from unnest(array['logo', 'background']) k;
end;
$$;

-- Початок генерації: перевіряє власника й ліміт, створює запис 'pending', повертає його id.
-- Викликає сервер від імені власника (з його сесією)
create or replace function public.ai_start(p_shop uuid, p_kind text, p_mode text, p_params jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_city text;
begin
  if not public.is_owner(p_shop) then raise exception 'forbidden'; end if;

  -- блокуємо рядок майстерні, щоб два одночасні натискання не обійшли ліміт
  select lower(trim(city)) into v_city from shops where id = p_shop for update;

  if exists (select 1 from ai_generations where shop_id = p_shop and status = 'pending'
             and created_at > now() - interval '2 minutes') then
    raise exception 'busy';
  end if;
  if public.ai_used(p_shop, p_kind) >= public.ai_quota(p_kind) then
    raise exception 'quota';
  end if;

  insert into ai_generations (shop_id, kind, mode, params, city)
  values (p_shop, p_kind, coalesce(p_mode, 'generate'), coalesce(p_params, '{}'), v_city)
  returning id into v_id;
  return v_id;
end;
$$;

grant execute on function public.ai_usage(uuid) to authenticated;
grant execute on function public.ai_start(uuid, text, text, jsonb) to authenticated;
revoke execute on function public.ai_usage(uuid) from anon;
revoke execute on function public.ai_start(uuid, text, text, jsonb) from anon;

-- ---------------------------------------------------------------------
-- 4. Сховище для фонів і варіантів логотипа: branding/<shop_id>/…
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "branding owner write"  on storage.objects;
drop policy if exists "branding owner update" on storage.objects;
drop policy if exists "branding owner delete" on storage.objects;
drop policy if exists "branding owner read"   on storage.objects;
create policy "branding owner write" on storage.objects for insert to authenticated
  with check (bucket_id = 'branding' and public.is_owner(((storage.foldername(name))[1])::uuid));
create policy "branding owner update" on storage.objects for update to authenticated
  using (bucket_id = 'branding' and public.is_owner(((storage.foldername(name))[1])::uuid));
create policy "branding owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'branding' and public.is_owner(((storage.foldername(name))[1])::uuid));
create policy "branding owner read" on storage.objects for select to authenticated
  using (bucket_id = 'branding' and public.is_owner(((storage.foldername(name))[1])::uuid));