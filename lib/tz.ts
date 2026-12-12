// Робота з часом у часовому поясі майстерні (Europe/Warsaw), незалежно від поясу телефону

// Різниця між часом у поясі tz і UTC у мілісекундах для конкретного моменту
function offsetMs(date: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(date);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - date.getTime();
}

// '2026-11-03' + '10:30' у поясі майстерні → точний момент часу (Date)
export function zonedTimeToUtc(day: string, hm: string, tz: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  const [hh, mm] = hm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const first = offsetMs(new Date(guess), tz);
  let ts = guess - first;
  const second = offsetMs(new Date(ts), tz);   // поправка в дні переходу на літній/зимовий час
  if (second !== first) ts = guess - second;
  return new Date(ts);
}

// Момент часу → день 'YYYY-MM-DD' у поясі майстерні
export const dayInTz = (iso: string | Date, tz: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(iso));

// Момент часу → 'HH:MM' у поясі майстерні
export const timeInTz = (iso: string | Date, tz: string) =>
  new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date(iso));

// '2026-11-03' + 2 → '2026-11-05'
export const addDays = (day: string, n: number) =>
  new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);