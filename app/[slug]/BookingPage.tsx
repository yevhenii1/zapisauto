'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { errorKey, useLang, type TKey } from '@/lib/i18n';
import { durationLabel, todayIn, weekdayShort, dayDate, dayLong } from '@/lib/format';
import { addVisitToken } from '@/lib/visits';
import { getClientProfile, saveClientProfile } from '@/lib/client-profile';
import { getChatToken } from '@/lib/chat-storage';
import { ChatWidget } from '@/components/ChatWidget';
import { ClientInstall } from '@/components/ClientInstall';
import type { Parts, Service, Shop } from '@/lib/types';
import type { RealSeason } from '@/lib/season';
import { TopBar } from '@/components/TopBar';
import { ShopHeader } from '@/components/ShopHeader';
import { MyVisits } from './MyVisits';

type Slot = { slot: string; starts_at: string };

export function BookingPage({ shop, services: allServices, isOwner, season }: {
  shop: Shop; services: Service[]; isOwner: boolean; season: RealSeason | null;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [svcId, setSvcId] = useState<string | null>(null);
  const [parts, setParts] = useState<Parts | null>(null);
  const [days, setDays] = useState<{ day: string; is_open: boolean }[]>([]);
  const [day, setDay] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  // Клієнт уже записувався з цього телефона — підставляємо його ім'я й телефон
  useEffect(() => {
    const p = getClientProfile();
    if (!p) return;
    setName((v) => v || p.name);
    setPhone((v) => v || p.phone);
  }, []);
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [comment, setComment] = useState('');
  const [rodo, setRodo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TKey | null>(null);

  // Сезонна послуга — першою і з позначкою (лише коли сезонне оформлення увімкнене)
  const seasonSvcId = season ? shop.season_service_id : null;
  const services = useMemo(() => {
    const top = allServices.find((s) => s.id === seasonSvcId);
    return top ? [top, ...allServices.filter((s) => s !== top)] : allServices;
  }, [allServices, seasonSvcId]);

  const svc = services.find((s) => s.id === svcId) ?? null;
  const phoneOk = phone.replace(/\D/g, '').length >= 9;

  // Відкриті дні на найближчий період
  useEffect(() => {
    supabase.rpc('get_open_days', { p_shop: shop.id, p_from: todayIn(shop.timezone), p_days: shop.max_days_ahead })
      .then(({ data }) => setDays((data ?? []) as { day: string; is_open: boolean }[]));
  }, [supabase, shop.id, shop.timezone, shop.max_days_ahead]);

  // Вільні години для обраної послуги й дня
  const loadSlots = useCallback(async () => {
    if (!svcId || !day) { setSlots(null); return; }
    setSlots(null);
    const { data } = await supabase.rpc('get_free_slots', { p_shop: shop.id, p_service: svcId, p_day: day });
    setSlots((data ?? []) as Slot[]);
  }, [supabase, shop.id, svcId, day]);

  useEffect(() => { setSlot(null); loadSlots(); }, [loadSlots]);

  const ready = !!svc && !!slot && (!svc.asks_parts || !!parts);
  const canSubmit = ready && name.trim().length >= 2 && phoneOk && rodo && !busy;

  async function submit() {
    if (!canSubmit || !svc || !slot) return;
    setBusy(true);
    setError(null);
    const { data, error: err } = await supabase.rpc('create_booking', {
      p_shop: shop.id, p_service: svc.id, p_starts_at: slot.starts_at,
      p_name: name.trim(), p_phone: phone.trim(), p_comment: comment.trim() || null,
      p_parts: svc.asks_parts ? parts : null, p_lang: lang,
    });
    const row = Array.isArray(data) ? data[0] : null;
    if (err || !row) {
      const k = errorKey(err?.message);
      setError(k);
      setBusy(false);
      if (k === 'err_slot_taken' || k === 'err_time_out_of_range') { setSlot(null); loadSlots(); }
      return;
    }
    addVisitToken(shop.slug, row.cancel_token);
    saveClientProfile(name, phone);
    // Якщо клієнт уже писав у чат — прив'язуємо розмову до нового запису
    const chatToken = getChatToken(shop.slug);
    if (chatToken) await supabase.rpc('chat_link_booking', { p_token: chatToken, p_visit: row.cancel_token });
    router.push(`/${shop.slug}/v/${row.cancel_token}?new=1`);
  }

  const summary = ready && svc && slot && day
    ? [svc.name, `${dayLong(day, lang)}, ${slot.slot.slice(0, 5)}`, svc.asks_parts && parts ? t(parts === 'shop' ? 'partsShop' : 'partsOwn') : '']
        .filter(Boolean).join(' · ')
    : t('pick');

  return (
    <main className="app">
      <TopBar slug={isOwner ? shop.slug : undefined} view="client" />
      <ShopHeader shop={shop} season={season} />
      <ClientInstall slug={shop.slug} />
      <MyVisits slug={shop.slug} timezone={shop.timezone} />

      <h2>{t('service')}</h2>
      <div className="svc">
        {services.map((s) => (
          <button key={s.id} type="button" aria-pressed={svcId === s.id}
                  onClick={() => { setSvcId(s.id); setParts(null); setError(null); }}>
            <span>
              {s.id === seasonSvcId && <em className="seasonTag">{t('seasonTag')}</em>}
              {s.name}<small>{durationLabel(s.duration_min, t as (k: string) => string)}</small>
            </span>
            {s.price_from != null && <span className="price">{t('from')} {Number(s.price_from)} zł</span>}
          </button>
        ))}
      </div>

      {svc?.asks_parts && (
        <>
          <h2>{t('partsQ')}</h2>
          <div className="choice">
            {(['shop', 'own'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={parts === v} onClick={() => setParts(v)}>
                {t(v === 'shop' ? 'partsShop' : 'partsOwn')}
              </button>
            ))}
          </div>
          <p className="hint" style={{ marginTop: 8 }}>{t('partsHint')}</p>
        </>
      )}

      <h2>{t('day')}</h2>
      <div className="days">
        {days.map(({ day: d, is_open }) => (
          <button key={d} type="button" className="day" aria-pressed={day === d} disabled={!is_open}
                  onClick={() => { setDay(d); setError(null); }}>
            <span>{weekdayShort(d, lang)}</span>
            <b>{dayDate(d).getUTCDate()}</b>
            <span>{is_open ? '' : t('closed')}</span>
          </button>
        ))}
      </div>

      <h2>{t('time')}</h2>
      {!svcId || !day ? (
        <p className="hint">{t('pickFirst')}</p>
      ) : slots === null ? (
        <p className="hint">{t('loading')}</p>
      ) : slots.length === 0 ? (
        <p className="hint">{t('noSlots')}</p>
      ) : (
        <div className="slots">
          {slots.map((s) => (
            <button key={s.starts_at} type="button" aria-pressed={slot?.starts_at === s.starts_at} onClick={() => setSlot(s)}>
              {s.slot.slice(0, 5)}
            </button>
          ))}
        </div>
      )}

      <h2>{t('you')}</h2>
      <label className="lbl" htmlFor="fName">{t('name')}</label>
      <input className="field" id="fName" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />

      <label className="lbl" htmlFor="fPhone">{t('phone')}</label>
      <input className="field" id="fPhone" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} placeholder="+48 600 000 000"
             value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => setPhoneTouched(true)} />
      {phoneTouched && phone && !phoneOk && <p className="err">{t('phoneErr')}</p>}

      <label className="lbl" htmlFor="fComment">{t('comment')} ({t('optional')})</label>
      <textarea className="field" id="fComment" maxLength={500} placeholder={t('commentPh')}
                value={comment} onChange={(e) => setComment(e.target.value)} />
      <div className="count">{comment.length} / 500</div>

      <label className="check">
        <input type="checkbox" id="fRodo" checked={rodo} onChange={(e) => setRodo(e.target.checked)} />
        <span>{t('rodo')}</span>
      </label>

      <div className="bar">
        {error && <p className="err" style={{ margin: '0 0 8px' }}>{t(error)}</p>}
        <p className="summary">{summary}</p>
        <button className="cta" type="button" disabled={!canSubmit} onClick={submit}>
          {busy ? t('booking') : t('book')}
        </button>
      </div>

      {/* Кнопка чату стоїть над нижньою панеллю з «Zarezerwuj» */}
      <ChatWidget shop={shop} bottom={124} />
    </main>
  );
}