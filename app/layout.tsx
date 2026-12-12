import type { Metadata, Viewport } from 'next';
import { LangProvider } from '@/lib/i18n';

// Шрифти лежать у самому проєкті (пакети @fontsource), а не завантажуються з Google під час збірки:
// так збірка на Vercel не падає, коли Google Fonts відповідає з помилкою.
// Обидва мають польські літери (ą, ł, ż) і кирилицю (UA/RU)
import '@fontsource/manrope/400.css';
import '@fontsource/manrope/500.css';
import '@fontsource/manrope/600.css';
import '@fontsource/manrope/700.css';
import '@fontsource/rubik/600.css';
import '@fontsource/rubik/700.css';
// Фірмові шрифти назви майстерні (конструктор логотипа). Файл шрифту браузер качає лише там, де його використано
import '@fontsource/russo-one/400.css';
import '@fontsource/oswald/700.css';
import '@fontsource/montserrat/800.css';
import '@fontsource/exo-2/800.css';


import './globals.css';

export const metadata: Metadata = {
  title: 'ZapisAuto',
  description: 'Rezerwacja online dla warsztatów samochodowych',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl">
      <body>
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}