// Колірна математика: контраст (WCAG), 3 теми з одного кольору, головні кольори картинки

type RGB = [number, number, number];
type HSL = [number, number, number];

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function hexToRgb(h: string): RGB {
  const n = parseInt(h.replace('#', ''), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
export function rgbToHex([r, g, b]: RGB): string {
  return '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('').toUpperCase();
}
function rgbToHsl([r, g, b]: RGB): HSL {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min, s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToRgb([h, s, l]: HSL): RGB {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
const hsl = (h: number, s: number, l: number) => rgbToHex(hslToRgb([h, clamp(s), clamp(l)]));
const toHsl = (hex: string) => rgbToHsl(hexToRgb(hex));

export function luminance(hex: string) {
  return hexToRgb(hex)
    .map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
}
export function contrast(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// Колір тексту на кнопці: білий або майже чорний — що читається краще
export function onColor(bg: string) {
  return contrast(bg, '#FFFFFF') >= contrast(bg, '#16191C') ? '#FFFFFF' : '#16191C';
}

// Змінюємо світлоту fg, доки контраст з bg не досягне target
function ensureContrast(fg: string, bg: string, target: number, dir?: 1 | -1) {
  let [h, s, l] = toHsl(fg);
  const step = dir ?? (luminance(bg) > 0.4 ? -1 : 1);
  for (let i = 0; i < 60 && contrast(hsl(h, s, l), bg) < target; i++) l = clamp(l + step * 0.02);
  return hsl(h, s, l);
}

// Колір кнопки, на якому текст читається (контраст ≥ 4.5)
function buttonColor(base: string) {
  let c = base;
  for (let i = 0; i < 40 && contrast(c, onColor(c)) < 4.5; i++) {
    const [h, s, l] = toHsl(c);
    c = hsl(h, s, l > 0.5 ? l + 0.02 : l - 0.02);
  }
  return c;
}

export type ThemeKey = 'light' | 'dark' | 'bold';
export interface Theme { key: ThemeKey; primary: string; bg: string }

// Три теми з одного фірмового кольору. Зберігаємо лише кнопки й фон — решту рахує themeVars()
export function buildThemes(base: string): Theme[] {
  const [h, s] = toHsl(base);
  const sat = s < 0.08 ? 0 : s; // сірий/чорний бренд лишаємо нейтральним

  // 1. Світлий: майже білий фон з відтінком бренду, кнопки у фірмовому кольорі
  const lightBg = hsl(h, Math.min(sat, 0.3) * 0.5, 0.955);
  let lightPrimary = buttonColor(base);
  if (contrast(lightPrimary, lightBg) < 1.6) lightPrimary = buttonColor(ensureContrast(lightPrimary, lightBg, 2.2));

  // 2. Темний: глибокий фон у тому ж відтінку, кнопки світліші
  const darkBg = hsl(h, Math.min(sat, 0.35), 0.1);
  let darkPrimary = base;
  if (contrast(darkPrimary, darkBg) < 3) darkPrimary = ensureContrast(darkPrimary, darkBg, 3.2, 1);
  darkPrimary = buttonColor(darkPrimary);

  // 3. Яскравий: м'який фірмовий фон, глибокі контрастні кнопки
  const boldBg = sat ? hsl(h, clamp(sat * 0.75, 0.25, 0.7), 0.86) : '#E4E6E8';
  const boldPrimary = buttonColor(hsl(h, Math.min(sat, 0.6), 0.2));

  return [
    { key: 'light', primary: lightPrimary, bg: lightBg },
    { key: 'dark', primary: darkPrimary, bg: darkBg },
    { key: 'bold', primary: boldPrimary, bg: boldBg },
  ];
}

// Головні кольори картинки: зменшуємо до 64×64 і групуємо схожі пікселі.
// Перевага — насиченим кольорам середньої світлоти (небо, стіни, асфальт — слабкі кандидати)
export function extractColors(img: HTMLImageElement, max = 5): string[] {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, 64, 64);
  const px = ctx.getImageData(0, 0, 64, 64).data;
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < 200) continue; // прозорі пікселі логотипа пропускаємо
    const key = ((px[i] >> 4) << 8) | ((px[i + 1] >> 4) << 4) | (px[i + 2] >> 4);
    const b = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    b.n++; b.r += px[i]; b.g += px[i + 1]; b.b += px[i + 2];
    buckets.set(key, b);
  }
  const colors = [...buckets.values()].map((b) => {
    const rgb: RGB = [b.r / b.n, b.g / b.n, b.b / b.n];
    const [h, s, l] = rgbToHsl(rgb);
    const mid = clamp(1 - Math.abs(l - 0.42) * 2.2, 0.05, 1);
    return { hex: rgbToHex(rgb), h, score: Math.sqrt(b.n) * Math.pow(s, 1.5) * mid };
  }).sort((a, b) => b.score - a.score);

  const picked: typeof colors = [];
  for (const col of colors) {
    if (picked.every((p) => contrast(p.hex, col.hex) > 1.25 || Math.abs(p.h - col.h) > 25)) picked.push(col);
    if (picked.length === max) break;
  }
  return picked.map((p) => p.hex);
}

// Завантажуємо картинку так, щоб з неї можна було читати пікселі
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}