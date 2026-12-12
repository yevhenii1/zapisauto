import type { BusinessType } from '../types';
import type { RealSeason } from '../season';
import { hexToRgb } from '../palette';

// ---------------------------------------------------------------------
// Варіації, щоб фони різних майстерень не повторювались
// ---------------------------------------------------------------------
const BODY = ['sedan', 'SUV', 'station wagon', 'hatchback', 'coupe', 'compact crossover'];
const COLOR = ['glossy black', 'graphite grey', 'pearl white', 'silver', 'dark navy blue', 'deep burgundy'];
const ANGLE = ['front three-quarter view', 'side profile view', 'rear three-quarter view', 'low angle front view',
  'close-up of the headlight and hood', 'close-up of the front wheel'];

const SCENES: Record<BusinessType, string[]> = {
  sto: ['clean garage with the car raised on a two-post lift', 'workshop with a tool wall and red tool cabinets',
    'garage with the gate open to the evening street', 'night workshop with polished concrete floor',
    'tidy service bay with an open hood and work lights'],
  tires: ['tire shop with neat stacks of tires along the wall', 'service bay with a wheel balancing machine',
    'garage with the car on a lift and one wheel removed', 'night tire service with a wall of rims',
    'clean bay with a tire changer and fresh tires'],
  wash: ['car wash bay with the car covered in thick white foam', 'self-service wash bay with water spray in the light',
    'car wash tunnel with soft brushes and mist', 'wash bay at night with wet reflective floor',
    'hand wash station with a pressure washer and foam cannon'],
  detailing: ['detailing studio with linear LED ceiling lights reflecting on the paint', 'studio with a polishing machine on the hood',
    'dark studio with mirror-like paint reflections', 'bright minimal detailing bay with white walls',
    'paint protection film work area with soft lights'],
  diagnostics: ['service bay with the hood open and a diagnostic tablet glowing', 'clean workshop with a diagnostic scanner cart',
    'night workshop with a laptop connected to the car', 'bright modern service bay with diagnostic equipment',
    'garage with the engine bay lit by a work lamp'],
};

export interface BgCombo { body: string; color: string; angle: string; scene: string }
export const comboKey = (c: BgCombo) => `${c.body}|${c.color}|${c.angle}|${c.scene}`;

function hash(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}
const pick = <T,>(list: T[], seed: string) => list[hash(seed) % list.length];

// n різних комбінацій, яких ще немає в майстерень того самого міста
export function pickCombos(type: BusinessType, seed: string, used: Set<string>, n = 3): BgCombo[] {
  const out: BgCombo[] = [];
  const taken = new Set(used);
  for (let i = 0; out.length < n && i < 200; i++) {
    const s = `${seed}:${i}`;
    const c = { body: pick(BODY, s + 'b'), color: pick(COLOR, s + 'c'), angle: pick(ANGLE, s + 'a'), scene: pick(SCENES[type], s + 's') };
    if (taken.has(comboKey(c))) continue;
    taken.add(comboKey(c));
    out.push(c);
  }
  return out;
}

// ---------------------------------------------------------------------
// Колір бренду словом (моделі краще розуміють назви, ніж hex)
// ---------------------------------------------------------------------
export function colorName(hex: string) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 0.12) return max > 0.7 ? 'cool white' : 'neutral white';
  const d = max - min;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 15 || h >= 345) return 'red';
  if (h < 40) return 'orange';
  if (h < 65) return 'amber yellow';
  if (h < 160) return 'green';
  if (h < 200) return 'teal';
  if (h < 255) return 'blue';
  if (h < 290) return 'purple';
  return 'magenta pink';
}

const SEASON_LINE: Record<RealSeason, string> = {
  winter: 'Subtle winter touch only: a few soft snowflakes caught in the light beams, faint frost on the car windows, cold bluish rim light. Keep the scene mostly unchanged.',
  spring: 'Subtle spring touch only: fresh soft daylight, a few green leaves or blossoms visible through the gate, light rain drops on the paint. Keep the scene mostly unchanged.',
  summer: 'Subtle summer touch only: warm golden-hour sunlight through the gate, slight warm haze. Keep the scene mostly unchanged.',
  autumn: 'Subtle autumn touch only: a few orange leaves on the floor near the gate, warm low evening light, light mist. Keep the scene mostly unchanged.',
};

const RULES =
  'Strictly no text, no letters, no numbers, no logos, no brand emblems, no badges, no license plates, no people, no watermarks. ' +
  'Keep the bottom quarter of the frame darker and simple, because it will fade into the page.';

// Фон «з нуля»
export function backgroundPrompt(c: BgCombo, brandHex: string, season: RealSeason | null) {
  return [
    `Photorealistic wide banner photograph, 16:9, professional automotive photography.`,
    `${c.angle} of a fictional generic modern ${c.color} ${c.body} in a ${c.scene}. ` +
    `The car is not any real brand: smooth blank grille, no manufacturer badge, no emblem, no rings, no logo on the wheels.`,
    `Moody cinematic lighting with a subtle ${colorName(brandHex)} accent light, clean and premium look, shallow depth of field.`,
    season ? SEASON_LINE[season] : '',
    RULES,
  ].filter(Boolean).join(' ');
}

// «Покращити моє фото»: три різні настрої для того самого фото
export const ENHANCE_MOODS = ['clean', 'evening', 'brand'] as const;
export type EnhanceMood = (typeof ENHANCE_MOODS)[number];

export function enhancePrompt(mood: EnhanceMood, brandHex: string) {
  const look = {
    clean: 'Make it look like a professional daytime photo: balanced exposure, crisp details, natural colors.',
    evening: 'Turn it into a cinematic evening shot: darker sky, warm interior lights glowing, soft reflections on the ground.',
    brand: `Give it a premium look with subtle ${colorName(brandHex)} accent lighting that matches the brand color.`,
  }[mood];
  return [
    'Edit this photo of a car service business. Keep the real building, gate, signage shapes and layout exactly as they are — do not invent a different place.',
    'Remove clutter, trash and random objects, straighten the perspective, improve lighting and sharpness.',
    look,
    'Blur or remove any license plates and people. Do not add any new text or logos. Output a 16:9 image.',
  ].join(' ');
}