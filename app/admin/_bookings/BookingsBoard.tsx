'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { useLang } from '@/lib/i18n';
import { dayDate, dayLong, todayIn, weekdayShort } from '@/lib/format';
import { addDays, dayInTz, zonedTimeToUtc } from '@/lib/tz';
import { BOOKING_FIELDS, type Booking, type TimeBlock } from '@/lib/types';
import { useShop } from '../ShopContext';
import { BookingItem, BlockItem } from './BookingItem';
import { NewBookingSheet } from './NewBookingSheet';
import { BlockSheet } from './BlockSheet';
import { DayGrid } from './DayGrid';
import { useOwnerChat } from '../_chat/OwnerChat';

const DAYS_SHOWN = 32; // вчора + сьогодні + 30 днів наперед

type Hours = Record<number, { opens: string; closes: string }>;

// Розділ «Записи»: дні зверху, сітка годин, список дня, кнопки додавання
export function BookingsBoard() {
  const shop = useShop();
  const t = useAdminT();
  const { lang } = useLang();
  const supabase = useMemo(() => createClient(), []);
  const tz = shop.timezone;

  const today = todayIn(tz);
  const days = useMemo(() => Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i - 1)), [today]);

  const [day, setDay] = useState(today);       // при вході завжди відкритий сьогоднішній день
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [blocks, setBlocks] = useState<TimeBlock[]>([]);
  const [openDays, setOpenDays] = useState<Record<string, boolean>>({});
  const [hours, setHours] = useState<Hours>({});
  const [loading, setLoading] = useState(true);
  const [sheet, setSheet] = useState<'booking' | 'block' | null>(null);
  const [pickedTime, setPickedTime] = useState<string | undefined>(undefined);
  const stripRef = useRef<HTMLDivElement>(null);
  const chat = useOwnerChat();
  const [flashId, setFlashId] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ convId: string; name: string; phone: string } | null>(null);

  
  // Відкрили з push-сповіщення про запис (/admin?day=2026-12-20) — показуємо той день
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const d = params.get('day');
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    setDay(d);
    params.delete('day');
    const q = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (q ? `?${q}` : ''));
  }, []);

  // Завантажуємо записи, блокування, відкриті дні й години роботи
  const load = useCallback(async () => {
    const from = zonedTimeToUtc(days[0], '00:00', tz).toISOString();
    const to = zonedTimeToUtc(addDays(days[days.length - 1], 1), '00:00', tz).toISOString();
    const [b, bl, od, wh] = await Promise.all([
      supabase.from('bookings').select(BOOKING_FIELDS).eq('shop_id', shop.id)
        .gte('starts_at', from).lt('starts_at', to).order('starts_at'),
      supabase.from('time_blocks').select('id, starts_at, ends_at, reason').eq('shop_id', shop.id)
        .gte('starts_at', from).lt('starts_at', to),
      supabase.rpc('get_open_days', { p_shop: shop.id, p_from: days[0], p_days: days.length }),
      supabase.from('working_hours').select('weekday, opens, closes').eq('shop_id', shop.id),
    ]);
    setBookings((b.data ?? []) as Booking[]);
    setBlocks((bl.data ?? []) as TimeBlock[]);
    setOpenDays(Object.fromEntries(((od.data ?? []) as { day: string; is_open: boolean }[]).map((d) => [d.day, d.is_open])));
    setHours(Object.fromEntries(((wh.data ?? []) as { weekday: number; opens: string; closes: string }[])
      .map((h) => [h.weekday, { opens: h.opens.slice(0, 5), closes: h.closes.slice(0, 5) }])));
    setLoading(false);
  }, [supabase, shop.id, tz, days]);

  // Перше завантаження + автооновлення щохвилини (нові онлайн-записи з'являться самі)
  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  // Прокручуємо стрічку днів так, щоб обраний день було видно
  useEffect(() => {
    stripRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [day]);

  // Скільки активних записів у кожен день (число на кружечку)
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const b of bookings) if (b.status === 'confirmed') {
      const d = dayInTz(b.starts_at, tz);
      c[d] = (c[d] ?? 0) + 1;
    }
    return c;
  }, [bookings, tz]);

  // Записи й блокування обраного дня, по часу
  const dayBookings = useMemo(() => bookings.filter((b) => dayInTz(b.starts_at, tz) === day), [bookings, day, tz]);
  const dayBlocks = useMemo(() => blocks.filter((x) => dayInTz(x.starts_at, tz) === day), [blocks, day, tz]);
  const items = useMemo(() => [
    ...dayBookings.map((b) => ({ kind: 'booking' as const, at: b.starts_at, b })),
    ...dayBlocks.map((x) => ({ kind: 'block' as const, at: x.starts_at, x })),
  ].sort((a, b) => a.at.localeCompare(b.at)), [dayBookings, dayBlocks]);

  const isOpen = openDays[day] !== false;
  const dayHours = isOpen ? hours[dayDate(day).getUTCDay()] ?? null : null;
  const label = (d: string) => d === today ? t('today') : d === addDays(today, 1) ? t('tomorrow')
    : d === addDays(today, -1) ? t('yesterday') : weekdayShort(d, lang);
  // «+ Записати» з чату: відкриваємо форму запису з ім'ям і телефоном людини
  useEffect(() => {
    if (!chat.newFromChat) return;
    setPrefill(chat.newFromChat);
    chat.clearNewFromChat();
    setPickedTime(undefined);
    setSheet('booking');
  }, [chat]);

  const afterSave = async (bookingId?: string) => {
    // запис зроблено з чату — прив'язуємо розмову до нового запису
    if (prefill && bookingId) {
      await supabase.rpc('owner_chat_link', { p_conv: prefill.convId, p_booking: bookingId });
      chat.reload();
    }
    setPrefill(null);
    setSheet(null);
    load();
  };

  // Натиснули на зайняту годину: онлайн-запис → чат; по телефону → показуємо картку
  const onBusy = async (b: Booking) => {
    const ok = await chat.openForBooking(b.id);
    if (ok) return;
    setFlashId(b.id);
    document.getElementById(`bk-${b.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => setFlashId(null), 1800);
  };
  const unread = useMemo(
    () => Object.fromEntries(Object.entries(chat.byBooking).map(([id, c]) => [id, c.unread_owner])),
    [chat.byBooking],
  );
  const openBooking = (time?: string) => { setPickedTime(time); setSheet('booking'); };

  return (
    <>
      <div className="days" ref={stripRef} style={{ marginTop: 16 }}>
        {days.map((d) => (
          <button key={d} type="button" className="day" aria-pressed={day === d} onClick={() => setDay(d)}
                  style={openDays[d] === false ? { opacity: 0.45 } : undefined}>
            <span>{label(d)}</span>
            <b>{dayDate(d).getUTCDate()}</b>
            <span>{openDays[d] === false ? t('closed') : ''}</span>
            {counts[d] ? <i className="cnt">{counts[d]}</i> : null}
          </button>
        ))}
      </div>

      <div className="dayHead">
        <h3 className="dayTitle">{dayLong(day, lang)}</h3>
        {day !== today && (
          <button className="btnSm" type="button" onClick={() => setDay(today)}>{t('today')}</button>
        )}
      </div>

      {!loading && (
        <DayGrid day={day} tz={tz} hours={dayHours} stations={shop.stations}
                 bookings={dayBookings} blocks={dayBlocks} unread={unread} onPick={openBooking} onBusy={onBusy} />
      )}

      <div className="addRow">
        <button className="btnSm" type="button" onClick={() => openBooking()}>{t('addBooking')}</button>
        <button className="btnSm" type="button" onClick={() => setSheet('block')}>{t('addBlock')}</button>
      </div>

      <div className="list">
        {loading ? <p className="hint">{t('loading')}</p>
          : !isOpen && items.length === 0 ? <p className="hint">{t('closedDay')}</p>
          : items.length === 0 ? <p className="hint">{t('noBook')}</p>
          : items.map((it) => it.kind === 'booking'
            ? <BookingItem key={it.b.id} b={it.b} tz={tz} flash={flashId === it.b.id} onChange={load} />
            : <BlockItem key={it.x.id} block={it.x} tz={tz} onChange={load} />)}
      </div>

      {sheet === 'booking' && (
        <NewBookingSheet shopId={shop.id} tz={tz} day={day} initialTime={pickedTime}
                         initialName={prefill?.name} initialPhone={prefill?.phone}
                         onClose={() => { setSheet(null); setPrefill(null); }} onSaved={afterSave} />
      )}
      {sheet === 'block' && (
        <BlockSheet shopId={shop.id} tz={tz} day={day} onClose={() => setSheet(null)} onSaved={afterSave} />
      )}
    </>
  );
}
