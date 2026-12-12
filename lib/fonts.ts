import type { BrandFont } from './types';

// Фірмові шрифти для назви майстерні. Самі файли підключені в app/layout.tsx (пакети @fontsource)
export const BRAND_FONTS: Record<BrandFont, { family: string; label: string }> = {
  russo: { family: "'Russo One', system-ui, sans-serif", label: 'Russo One' },
  oswald: { family: "'Oswald', system-ui, sans-serif", label: 'Oswald' },
  montserrat: { family: "'Montserrat', system-ui, sans-serif", label: 'Montserrat' },
  exo2: { family: "'Exo 2', system-ui, sans-serif", label: 'Exo 2' },
};
export const BRAND_FONT_KEYS = Object.keys(BRAND_FONTS) as BrandFont[];