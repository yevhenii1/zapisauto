-- =====================================================================
-- ZapisAuto — очищення бази перед запуском schema.sql
-- УВАГА: видаляє ВСІ майстерні, послуги та записи. Запускайте лише на тестовій базі.
-- Порядок: 1) reset.sql → Run  2) schema.sql → Run
-- =====================================================================

-- Політики логотипів у сховищі
drop policy if exists "logos owner write"  on storage.objects;
drop policy if exists "logos owner update" on storage.objects;
drop policy if exists "logos owner delete" on storage.objects;
drop policy if exists "logos owner read"   on storage.objects;
drop policy if exists "branding owner write"  on storage.objects;
drop policy if exists "branding owner update" on storage.objects;
drop policy if exists "branding owner delete" on storage.objects;
drop policy if exists "branding owner read"   on storage.objects;

-- Планувальник нагадувань (якщо є)
do $$ begin perform cron.unschedule('zapisauto-push-reminders'); exception when others then null; end $$;

-- Таблиці (разом із їхніми політиками, тригерами й індексами)
drop table if exists public.client_push        cascade;
drop table if exists public.push_subscriptions cascade;
drop table if exists public.messages       cascade;
drop table if exists public.conversations  cascade;
drop table if exists public.ai_generations cascade;
drop table if exists public.bookings      cascade;
drop table if exists public.time_blocks   cascade;
drop table if exists public.open_holidays cascade;
drop table if exists public.days_off      cascade;
drop table if exists public.working_hours cascade;
drop table if exists public.services      cascade;
drop table if exists public.shops         cascade;

-- Функції обох версій схеми, з будь-якими параметрами
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('is_owner', 'get_busy', 'create_booking', 'is_pl_holiday', 'day_hours',
                        'has_free_station', 'get_open_days', 'get_free_slots', '_insert_booking',
                        'get_visit', 'cancel_visit', 'owner_create_booking', 'shop_defaults',
                        'shops_protect', 'ai_quota', 'ai_used', 'ai_usage', 'ai_start',
                        '_chat_post', 'chat_start', 'chat_open_visit', 'chat_link_booking', 'chat_send',
                        'chat_get', 'chat_unread', 'owner_chat_send', 'owner_chat_read', 'owner_chat_for_booking', 'owner_chat_link', 'owner_push_subscribe', 'push_notify', 'client_push_subscribe', 'push_reminders')
  loop
    execute 'drop function if exists ' || f.sig || ' cascade';
  end loop;
end $$;
