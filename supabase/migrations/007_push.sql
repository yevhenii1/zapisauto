-- =====================================================================
-- ZapisAuto — міграція 007: push-сповіщення
-- Запускати ОДИН раз у Supabase → SQL Editor. Повторний запуск безпечний.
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
