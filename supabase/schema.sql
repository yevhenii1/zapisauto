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

-- Фірмовий шрифт назви (те саме, що migrations/004_brand_font.sql)
alter table public.shops
  add column if not exists brand_font text
    check (brand_font is null or brand_font in ('russo', 'oswald', 'montserrat', 'exo2'));

-- =====================================================================
-- Чат клієнта з СТО (те саме, що migrations/005_chat.sql)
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

-- Чат ↔ записи (те саме, що migrations/006_chat_link.sql)
-- Власник записав людину з чату («+ Записати») — прив'язуємо розмову до нового запису
create or replace function public.owner_chat_link(p_conv uuid, p_booking uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_shop uuid;
begin
  select shop_id into v_shop from conversations where id = p_conv;
  if v_shop is null or not public.is_owner(v_shop) then raise exception 'forbidden'; end if;
  if not exists (select 1 from bookings where id = p_booking and shop_id = v_shop) then raise exception 'forbidden'; end if;
  update conversations set booking_id = p_booking
  where id = p_conv and booking_id is null
    and not exists (select 1 from conversations x where x.booking_id = p_booking);
end;
$$;
revoke all on function public.owner_chat_link(uuid, uuid) from public;
grant execute on function public.owner_chat_link(uuid, uuid) to authenticated;

-- Відкрити чат із картки запису. Тепер спершу шукаємо вже наявну розмову —
-- так працює й запис «по телефону», якщо людина раніше писала в чат
create or replace function public.owner_chat_for_booking(p_booking uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare b bookings; v_id uuid;
begin
  select * into b from bookings where id = p_booking;
  if b.id is null or not public.is_owner(b.shop_id) then raise exception 'forbidden'; end if;
  select id into v_id from conversations where booking_id = b.id;
  if v_id is not null then return v_id; end if;
  if b.source <> 'online' then raise exception 'no_chat'; end if;
  insert into conversations (shop_id, booking_id, client_name, client_phone, lang)
  values (b.shop_id, b.id, b.customer_name, b.customer_phone, b.lang)
  returning id into v_id;
  return v_id;
end;
$$;

-- =====================================================================
-- Push-сповіщення (те саме, що migrations/007_push.sql)
-- =====================================================================
-- Підписка одного пристрою (телефона/браузера) на сповіщення.
-- Власник: shop_id заповнений. Клієнт (пізніше): conversation_id заповнений.
create table if not exists public.push_subscriptions (
  id              uuid primary key default gen_random_uuid(),
  endpoint        text not null unique,
  p256dh          text not null,
  auth            text not null,
  shop_id         uuid references public.shops(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  user_agent      text,
  created_at      timestamptz not null default now(),
  check ((shop_id is not null) <> (conversation_id is not null))
);
create index if not exists push_subscriptions_shop on public.push_subscriptions (shop_id) where shop_id is not null;
create index if not exists push_subscriptions_conv on public.push_subscriptions (conversation_id) where conversation_id is not null;

alter table public.push_subscriptions enable row level security;
-- Власник бачить і може видалити підписки свого СТО. Додавати — лише через функцію нижче
drop policy if exists "push owner read" on public.push_subscriptions;
create policy "push owner read" on public.push_subscriptions for select using (shop_id is not null and public.is_owner(shop_id));
drop policy if exists "push owner delete" on public.push_subscriptions;
create policy "push owner delete" on public.push_subscriptions for delete using (shop_id is not null and public.is_owner(shop_id));

-- Власник вмикає сповіщення на цьому пристрої (той самий пристрій повторно — оновлюємо ключі)
create or replace function public.owner_push_subscribe(p_shop uuid, p_endpoint text, p_p256dh text, p_auth text, p_ua text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner(p_shop) then raise exception 'forbidden'; end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 then raise exception 'invalid'; end if;
  insert into push_subscriptions (endpoint, p256dh, auth, shop_id, user_agent)
  values (p_endpoint, p_p256dh, p_auth, p_shop, left(p_ua, 300))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, shop_id = excluded.shop_id,
        conversation_id = null, user_agent = excluded.user_agent;
end;
$$;
revoke all on function public.owner_push_subscribe(uuid, text, text, text, text) from public;
grant execute on function public.owner_push_subscribe(uuid, text, text, text, text) to authenticated;

-- Мова push-сповіщень (те саме, що migrations/008_push_lang.sql)
alter table public.push_subscriptions
  add column if not exists lang text not null default 'pl' check (lang in ('pl', 'uk', 'ru'));

drop function if exists public.owner_push_subscribe(uuid, text, text, text, text);
create or replace function public.owner_push_subscribe(p_shop uuid, p_endpoint text, p_p256dh text, p_auth text, p_ua text, p_lang text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_owner(p_shop) then raise exception 'forbidden'; end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 then raise exception 'invalid'; end if;
  insert into push_subscriptions (endpoint, p256dh, auth, shop_id, user_agent, lang)
  values (p_endpoint, p_p256dh, p_auth, p_shop, left(p_ua, 300), coalesce(nullif(p_lang, ''), 'pl'))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, shop_id = excluded.shop_id,
        conversation_id = null, user_agent = excluded.user_agent, lang = excluded.lang;
end;
$$;
revoke all on function public.owner_push_subscribe(uuid, text, text, text, text, text) from public;
grant execute on function public.owner_push_subscribe(uuid, text, text, text, text, text) to authenticated;

-- =====================================================================
-- Push: тригери, що кличуть сервер (те саме, що migrations/009_push_triggers.sql).
-- Потрібен секрет у Vault: select vault.create_secret('…', 'push_webhook_secret');
-- =====================================================================
-- Розширення для HTTP-запитів з бази
create extension if not exists pg_net with schema extensions;

-- Надсилає новий/змінений рядок на /api/push/notify (у тому ж форматі, що й вебхуки Supabase)
create or replace function public.push_notify()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  v_secret text;
  v_url    text := 'https://zapisauto.vercel.app/api/push/notify';   -- адреса сайту (змінити, якщо буде свій домен)
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_webhook_secret' limit 1;
  if v_secret is null then return new; end if;   -- секрет не створений — тихо нічого не робимо
  perform net.http_post(
    url     := v_url,
    body    := jsonb_build_object(
                 'type', tg_op,
                 'table', tg_table_name,
                 'record', to_jsonb(new),
                 'old_record', case when tg_op = 'UPDATE' then to_jsonb(old) end),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', v_secret),
    timeout_milliseconds := 5000
  );
  return new;
exception when others then
  -- сповіщення не повинні ламати запис чи повідомлення
  raise warning 'push_notify: %', sqlerrm;
  return new;
end;
$$;
revoke all on function public.push_notify() from public, anon, authenticated;

-- 💬 нове повідомлення від клієнта
drop trigger if exists push_on_message on public.messages;
create trigger push_on_message after insert on public.messages
for each row when (new.sender = 'client') execute function public.push_notify();

-- 📅 новий онлайн-запис
drop trigger if exists push_on_booking_insert on public.bookings;
create trigger push_on_booking_insert after insert on public.bookings
for each row when (new.source = 'online') execute function public.push_notify();

-- ❌ клієнт скасував запис
drop trigger if exists push_on_booking_cancel on public.bookings;
create trigger push_on_booking_cancel after update on public.bookings
for each row when (new.status = 'cancelled' and old.status <> 'cancelled' and new.cancelled_by = 'client')
execute function public.push_notify();


-- =====================================================================
-- Push-сповіщення для клієнтів (міграція 010)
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
