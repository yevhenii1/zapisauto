'use client';
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { dayLong } from '@/lib/format';
import { useLang } from '@/lib/i18n';
import { zonedTimeToUtc } from '@/lib/tz';
import type { Parts, Service } from '@/lib/types';
import { Sheet } from '@/components/Sheet';

// Ручний запис: клієнт подзвонив, власник вносить його сам
export function NewBookingSheet({ shopId, tz, day, initialTime, initialName, initialPhone, onClose, onSaved }: {
  shopId: string; tz: string; day: string; initialTime?: string; initialName?: string; initialPhone?: string;
  onClose: () => void; onSaved: (bookingId?: string) => void;
}) {
  const t = useAdminT();
  const { lang } = useLang();
  const [services, setServices] = useState<Service[] | null>(null);
  const [serviceId, setServiceId] = useState('');
  const [time, setTime] = useState(initialTime ?? '09:00');
  const [name, setName] = useState(initialName ?? '');
  const [phone, setPhone] = useState(initialPhone ?? '');
  const [comment, setComment] = useState('');
  const [parts, setParts] = useState<Parts>('shop');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Список послуг для вибору (лише активні)
  useEffect(() => {
    createClient().from('services').select('*').eq('shop_id', shopId).eq('active', true).order('position')
      .then(({ data }) => {
        const list = (data ?? []) as Service[];
        setServices(list);
        if (list[0]) setServiceId(list[0].id);
      });
  }, [shopId]);

  const service = services?.find((s) => s.id === serviceId);

  async function save() {
    if (name.trim().length < 2 || phone.replace(/\D/g, '').length < 9) { setError(t('errRequired')); return; }
    setBusy(true);
    setError(null);
    const { data, error: err } = await createClient().rpc('owner_create_booking', {
      p_shop: shopId,
      p_service: serviceId,
      p_starts_at: zonedTimeToUtc(day, time, tz).toISOString(),
      p_name: name.trim(),
      p_phone: phone.trim(),
      p_comment: comment.trim() || null,
      p_parts: service?.asks_parts ? parts : null,
    });
    setBusy(false);
    if (err) {
      setError(err.message.includes('slot_taken') ? t('errSlot')
        : err.message.includes('invalid_') ? t('errRequired') : t('errGeneric'));
      return;
    }
        const row = Array.isArray(data) ? (data[0] as { id: string } | undefined) : undefined;
    onSaved(row?.id);
  }

  return (
    <Sheet title={t('newBooking')} onClose={onClose}>
      <p className="hint" style={{ textTransform: 'capitalize' }}>{dayLong(day, lang)}</p>

      {services && services.length === 0 ? (
        <p className="card" style={{ marginTop: 12 }}>{t('noServices')}</p>
      ) : (
        <>
          <label className="lbl" htmlFor="mSvc">{t('service')}</label>
          <select className="field" id="mSvc" value={serviceId} onChange={(e) => setServiceId(e.target.value)}>
            {(services ?? []).map((s) => <option key={s.id} value={s.id}>{s.name} · {s.duration_min} min</option>)}
          </select>

          {service?.asks_parts && (
            <>
              <label className="lbl" htmlFor="mParts">{t('partsQ')}</label>
              <select className="field" id="mParts" value={parts} onChange={(e) => setParts(e.target.value as Parts)}>
                <option value="shop">{t('partsShopOpt')}</option>
                <option value="own">{t('partsOwnOpt')}</option>
              </select>
            </>
          )}

          <label className="lbl" htmlFor="mTime">{t('time')}</label>
          <input className="field" id="mTime" type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} />

          <label className="lbl" htmlFor="mName">{t('name')}</label>
          <input className="field" id="mName" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />

          <label className="lbl" htmlFor="mPhone">{t('phone')}</label>
          <input className="field" id="mPhone" type="tel" maxLength={20} value={phone} onChange={(e) => setPhone(e.target.value)} />

          <label className="lbl" htmlFor="mCmt">{t('comment')}</label>
          <textarea className="field" id="mCmt" maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} />
        </>
      )}

      {error && <p className="err">{error}</p>}
      <div className="sheetBtns">
        <button className="cta" type="button" disabled={busy || !serviceId} onClick={save}>{busy ? t('saving') : t('save')}</button>
        <button className="ghost" type="button" onClick={onClose}>{t('close')}</button>
      </div>
    </Sheet>
  );
}