import { addDays } from './tz';

// Державні свята Польщі (ті самі правила, що й у функції бази is_pl_holiday)

function easter(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Список свят року: дата 'YYYY-MM-DD' і польська назва
export function plHolidays(year: number): { day: string; name: string }[] {
  const e = easter(year);
  const list = [
    { day: `${year}-01-01`, name: 'Nowy Rok' },
    { day: `${year}-01-06`, name: 'Trzech Króli' },
    { day: e, name: 'Wielkanoc' },
    { day: addDays(e, 1), name: 'Poniedziałek Wielkanocny' },
    { day: `${year}-05-01`, name: 'Święto Pracy' },
    { day: `${year}-05-03`, name: 'Święto Konstytucji 3 Maja' },
    { day: addDays(e, 49), name: 'Zielone Świątki' },
    { day: addDays(e, 60), name: 'Boże Ciało' },
    { day: `${year}-08-15`, name: 'Wniebowzięcie NMP' },
    { day: `${year}-11-01`, name: 'Wszystkich Świętych' },
    { day: `${year}-11-11`, name: 'Święto Niepodległości' },
    ...(year >= 2025 ? [{ day: `${year}-12-24`, name: 'Wigilia' }] : []),
    { day: `${year}-12-25`, name: 'Boże Narodzenie' },
    { day: `${year}-12-26`, name: 'Drugi dzień Świąt' },
  ];
  return list.sort((x, y) => x.day.localeCompare(y.day));
}

// Свята від сьогодні на найближчі 12 місяців
export function upcomingHolidays(today: string) {
  const year = Number(today.slice(0, 4));
  const until = addDays(today, 365);
  return [...plHolidays(year), ...plHolidays(year + 1)].filter((h) => h.day >= today && h.day <= until);
}