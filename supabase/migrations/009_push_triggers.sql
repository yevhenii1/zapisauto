-- =====================================================================
-- ZapisAuto — міграція 009: база сама кличе сервер для push-сповіщень
-- Замість ручного налаштування вебхуків у панелі Supabase.
--
-- ПЕРЕД запуском один раз створіть секрет у Vault (НЕ зберігайте його у файлах):
--   select vault.create_secret('ВАШ_PUSH_WEBHOOK_SECRET', 'push_webhook_secret');
-- Значення має збігатися з PUSH_WEBHOOK_SECRET у Vercel.
--
-- Запускати ОДИН раз у Supabase → SQL Editor. Повторний запуск безпечний.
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
