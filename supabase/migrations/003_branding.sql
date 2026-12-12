-- =====================================================================
-- ZapisAuto — міграція 003: брендинг і генерації ШІ
-- Запускати ОДИН раз у Supabase → SQL Editor на базі, де вже є schema.sql.
-- Дані майстерень і записів не чіпає.
-- =====================================================================

-- 1. Нові поля майстерні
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

-- 2. Тариф змінює лише адміністратор (не власник через браузер)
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

-- 3. Генерації ШІ: історія, ліміти, параметри фонів (щоб не повторювати в одному місті)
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

-- Початок генерації: перевіряє власника й ліміт, створює запис 'pending', повертає його id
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

-- 4. Сховище для фонів і варіантів логотипа: branding/<shop_id>/…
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