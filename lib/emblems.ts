import type { BusinessType } from './types';

// Значки для логотипа (viewBox 0 0 64 64). Колір задається через fill.
// Згодом тут з'явиться ще один варіант — значок, намальований ШІ.
export type EmblemKey = 'wrench' | 'tire' | 'drop' | 'sparkle' | 'gauge' | 'car';

export const EMBLEMS: Record<EmblemKey, string> = {
  wrench: '<path d="M46 6c-7 0-12 6-11 13L9 45a6 6 0 0 0 9 9l26-26c7 1 13-4 13-11 0-2 0-3-1-5l-7 7-7-1-1-7 7-7c-1-1-2-2-4-2Z"/>',
  tire: '<path fill-rule="evenodd" d="M32 4a28 28 0 1 1 0 56 28 28 0 0 1 0-56Zm0 12a16 16 0 1 0 0 32 16 16 0 0 0 0-32Zm0 9a7 7 0 1 1 0 14 7 7 0 0 1 0-14Z"/>',
  drop: '<path d="M30 6C22 18 14 27 14 37a16 16 0 0 0 32 0C46 27 38 18 30 6Z"/><circle cx="50" cy="14" r="6"/><circle cx="54" cy="30" r="4"/>',
  sparkle: '<path d="M28 6l5 19 19 5-19 5-5 19-5-19-19-5 19-5z"/><path d="M50 38l2.5 8 8 2.5-8 2.5L50 59l-2.5-8-8-2.5 8-2.5z"/>',
  gauge: '<path fill-rule="evenodd" d="M32 10a28 28 0 0 1 24.2 42H7.8A28 28 0 0 1 32 10Zm0 8a20 20 0 0 0-18.3 28h36.6A20 20 0 0 0 32 18Z"/><path d="M29 41l15-15 3 3-15 15a3 3 0 0 1-3-3Z"/><circle cx="31" cy="42" r="5"/>',
  car: '<path fill-rule="evenodd" d="M14 26l5-11c1-2 3-3 5-3h16c2 0 4 1 5 3l5 11c4 1 7 4 7 8v10c0 2-1 3-3 3h-3a7 7 0 0 1-14 0H27a7 7 0 0 1-14 0h-3c-2 0-3-1-3-3V34c0-4 3-7 7-8Zm7-1h22l-4-8H25Z"/>',
};

export const DEFAULT_EMBLEM: Record<BusinessType, EmblemKey> = {
  sto: 'wrench', tires: 'tire', wash: 'drop', detailing: 'sparkle', diagnostics: 'gauge',
};

export type IconStyle = 'solid' | 'light' | 'dark';

// Квадратна іконка логотипа як SVG-рядок: її ж малюємо в попередньому перегляді й перетворюємо на PNG
export function iconSvg(emblem: EmblemKey, style: IconStyle, color: string, size = 512) {
  const bg = style === 'solid' ? color : style === 'light' ? '#FFFFFF' : '#16191C';
  const fg = style === 'solid' ? '#FFFFFF' : color;
  const ring = style === 'light'
    ? `<circle cx="32" cy="32" r="25" fill="none" stroke="${color}" stroke-width="2.5"/>`
    : '';
  const scale = style === 'light' ? 0.5 : 0.6;
  const shift = 32 - 32 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" fill="${bg}"/>${ring}` +
    `<g transform="translate(${shift} ${shift}) scale(${scale})" fill="${fg}">${EMBLEMS[emblem]}</g></svg>`;
}

// SVG → PNG 512×512 для завантаження в сховище
export async function svgToPng(svg: string, size = 512): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    cv.getContext('2d')!.drawImage(img, 0, 0, size, size);
    return await new Promise<Blob>((resolve, reject) =>
      cv.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}