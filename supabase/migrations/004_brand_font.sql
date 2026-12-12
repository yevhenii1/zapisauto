-- ZapisAuto — міграція 004: фірмовий шрифт назви майстерні (з конструктора логотипа)
-- Запускати ОДИН раз у Supabase → SQL Editor. Повторний запуск безпечний.
alter table public.shops
  add column if not exists brand_font text
    check (brand_font is null or brand_font in ('russo', 'oswald', 'montserrat', 'exo2'));