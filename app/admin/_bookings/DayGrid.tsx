'use client';
import { useAdminT } from '@/lib/admin-i18n';
import { zonedTimeToUtc } from '@/lib/tz';
import type { Booking, TimeBlock } from '@/lib/types';

const STEP = 30; // крок сітки, хвилин

const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const toHm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

// Сітка годин дня: вільні, частково зайняті, повністю зайняті, заблоковані й минулі.
// Натискання на вільну годину відкриває «+ Запис» з цим часом,
// на зайняту — чат клієнта (або картку запису, якщо записаний по телефону).
export function DayGrid({ day, tz, hours, stations, bookings, blocks, unread, onPick, onBusy }: {
  day: string;
  tz: string;
  hours: { opens: string; closes: string } | null;
  stations: number;
  bookings: Booking[];
  blocks: TimeBlock[];
  unread: Record<string, number>;          // непрочитані повідомлення за id запису
  onPick: (time: string) => void;
  onBusy: (b: Booking) => void;
}) {
  const t = useAdminT();
  if (!hours) return null;

  const now = Date.now();
  const active = bookings.filter((b) => b.status === 'confirmed');
  const slots: { hm: string; used: number; blocked: boolean; past: boolean; here: Booking[] }[] = [];

  for (let m = toMin(hours.opens); m < toMin(hours.closes); m += STEP) {
    const hm = toHm(m);
    const start = zonedTimeToUtc(day, hm, tz).getTime();
    const end = start + STEP * 60_000;
    const overlaps = (s: string, e: string) => Date.parse(s) < end && Date.parse(e) > start;
    // скільки станцій зайнято в цей проміжок
    const here = active.filter((b) => overlaps(b.starts_at, b.ends_at));
    const used = new Set(here.map((b) => b.station)).size;
    const blocked = blocks.some((x) => overlaps(x.starts_at, x.ends_at));
    slots.push({ hm, used, blocked, past: end <= now, here });
  }

  return (
    <div className="dayGrid">
      <div className="slotsSm">
        {slots.map((s) => {
          // Усі пости зайняті записами → година «зайнята»: показуємо послугу та ім'я клієнта, відкриваємо чат
          if (!s.blocked && s.used >= stations && s.here.length > 0) {
            const b = s.here[0];
            const dot = s.here.some((x) => (unread[x.id] ?? 0) > 0);
            return (
              <button key={s.hm} type="button" className={`busy${s.past ? ' past' : ''}`}
                      title={`${b.service_name} · ${b.customer_name}`} onClick={() => onBusy(b)}>
                {s.hm}
                <small>{b.service_name.split(' ')[0]}</small>
                <small className="who">{b.customer_name.trim().split(/\s+/)[0]}</small>
                {dot && <i className="slotDot" />}
              </button>
            );
          }
          const full = s.blocked || s.used >= stations;
          const disabled = full || s.past;
          return (
            <button key={s.hm} type="button" disabled={disabled}
                    className={`${full ? 'full' : s.used > 0 ? 'part' : ''}${s.past ? ' past' : ''}`}
                    title={s.blocked ? t('block') : stations > 1 ? `${s.used}/${stations}` : undefined}
                    onClick={() => onPick(s.hm)}>
              {s.hm}
              {!full && s.used > 0 && stations > 1 && <small>{s.used}/{stations}</small>}
            </button>
          );
        })}
      </div>
      <p className="hint small" style={{ marginTop: 6 }}>{t('gridHint')}</p>
    </div>
  );
}