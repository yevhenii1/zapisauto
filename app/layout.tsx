import type { Metadata, Viewport } from 'next';
import { Manrope, Rubik } from 'next/font/google';
import { LangProvider } from '@/lib/i18n';
import './globals.css';

// Шрифти сторінки клієнта: обидва мають польські літери (ą, ł, ż) і кирилицю (UA/RU)
const body = Manrope({ subsets: ['latin', 'latin-ext', 'cyrillic'], weight: ['400', '500', '600', '700'], variable: '--font-body' });
const display = Rubik({ subsets: ['latin', 'latin-ext', 'cyrillic'], weight: ['600', '700'], variable: '--font-display' });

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
    <html lang="pl" className={`${body.variable} ${display.variable}`}>
      <body>
        <LangProvider>{children}</LangProvider>
      </body>
    </html>
  );
}
