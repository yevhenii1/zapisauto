import type { CSSProperties } from 'react';
import type { Lang, Shop } from './types';
import { luminance, onColor } from './palette';

const LOCALE: Record<Lang, string> = { pl: 'pl-PL', uk: 'uk-UA', ru: 'ru-RU' };
export const locale = (lang: Lang) => LOCALE[lang];

// Сьогоднішня дата в часовому поясі майстерні, формат YYYY-MM-DD
export function todayIn(tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date());
}

// 'YYYY-MM-DD' → Date опівдні UTC (щоб назва дня не зсувалася через пояс)
export const dayDate = (day: string) => new Date(day + 'T12:00:00Z');

export function weekdayShort(day: string, lang: Lang) {
  return new Intl.DateTimeFormat(locale(lang), { weekday: 'short', timeZone: 'UTC' })
    .format(dayDate(day)).replace('.', '');
}

export function dayLong(day: string, lang: Lang) {
  return new Intl.DateTimeFormat(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(dayDate(day));
}

// Дата й час візиту у часовому поясі майстерні
export function visitDateTime(iso: string, tz: string, lang: Lang) {
  const d = new Date(iso);
  const date = new Intl.DateTimeFormat(locale(lang), { weekday: 'long', day: 'numeric', month: 'long', timeZone: tz }).format(d);
  const time = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(d);
  return { date, time, day: new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(d) };
}

export function durationLabel(min: number, t: (k: string) => string) {
  return min >= 60 ? `${String(min / 60).replace('.', ',')} ${t('h')}` : `${min} ${t('min')}`;
}

export function mapsUrl(shop: Pick<Shop, 'maps_url' | 'address'>) {
  if (shop.maps_url) return shop.maps_url;
  return 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(shop.address ?? '');
}

// Змішати колір із білим у JS (замість CSS color-mix, якого не знають старі Android-браузери)
function mixWhite(hex: string, pct: number): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `color-mix(in srgb, ${hex} ${pct}%, white)`;
  const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
  const ch = (i: number) => {
    const c = parseInt(h.slice(i, i + 2), 16);
    return Math.round(c * pct / 100 + 255 * (1 - pct / 100)).toString(16).padStart(2, '0');
  };
  return `#${ch(0)}${ch(2)}${ch(4)}`;
}

// Кольори майстерні як CSS-змінні
export function themeVars(shop: Pick<Shop, 'primary_color' | 'bg_color'>): CSSProperties {
  const v: Record<string, string> = {
    '--primary': shop.primary_color,
    '--on-primary': onColor(shop.primary_color),
  };
  if (shop.bg_color) {
    const dark = luminance(shop.bg_color) < 0.2;
    v['--bg'] = shop.bg_color;
    v['--ink'] = dark ? '#F1F3F5' : '#16191C';
    v['--muted'] = dark ? 'rgba(241,243,245,.7)' : 'rgba(22,25,28,.64)';
    v['--surface'] = mixWhite(shop.bg_color, dark ? 86 : 35);
    v['--line'] = dark ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.13)';
  }
  return v as CSSProperties;
}

export function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'S';
}

export function slugify(name: string) {
  return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}