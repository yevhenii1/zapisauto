import { Exo_2, Montserrat, Oswald, Russo_One } from 'next/font/google';
import type { BrandFont } from './types';

// Шрифти для назви майстерні. preload: false — файл шрифту завантажується лише там, де він справді потрібен
const russo = Russo_One({ subsets: ['latin', 'latin-ext', 'cyrillic'], weight: '400', preload: false, display: 'swap' });
const oswald = Oswald({ subsets: ['latin', 'latin-ext', 'cyrillic'], weight: '700', preload: false, display: 'swap' });
const montserrat = Montserrat({ subsets: ['latin', 'latin-ext', 'cyrillic'], weight: '800', preload: false, display: 'swap' });
const exo2 = Exo_2({ subsets: ['latin', 'latin-ext', 'cyrillic'], weight: '800', preload: false, display: 'swap' });

export const BRAND_FONTS: Record<BrandFont, { family: string; label: string }> = {
  russo: { family: russo.style.fontFamily, label: 'Russo One' },
  oswald: { family: oswald.style.fontFamily, label: 'Oswald' },
  montserrat: { family: montserrat.style.fontFamily, label: 'Montserrat' },
  exo2: { family: exo2.style.fontFamily, label: 'Exo 2' },
};
export const BRAND_FONT_KEYS = Object.keys(BRAND_FONTS) as BrandFont[];