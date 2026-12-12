import type { Season } from './types';

export type RealSeason = Exclude<Season, 'off' | 'auto'>;

// Відтінок сезону: ним ледь-ледь (≈6%) підфарбовується фон сторінки і малюються декорації
export const SEASON_TINT: Record<RealSeason, string> = {
  winter: '#4C8BD6', spring: '#3E9B5F', summer: '#E09A1F', autumn: '#C8642A',
};

// Сезон за календарем: зима — грудень–лютий, весна — березень–травень, літо — червень–серпень, осінь — вересень–листопад
export function calendarSeason(tz = 'Europe/Warsaw', date = new Date()): RealSeason {
  const m = Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'numeric' }).format(date)); // 1–12
  return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'spring' : m <= 8 ? 'summer' : 'autumn';
}

// Що показувати зараз: null — сезонне оформлення вимкнене
export function activeSeason(season: Season, tz?: string): RealSeason | null {
  if (season === 'off') return null;
  return season === 'auto' ? calendarSeason(tz) : season;
}