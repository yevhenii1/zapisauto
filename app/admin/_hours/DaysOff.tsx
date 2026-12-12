'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { useLang } from '@/lib/i18n';
import { dayDate, locale, todayIn } from '@/lib/format';
import { addDays } from '@/lib/tz';
import { Sheet } from '@/components/Sheet';
import { useShop } from '../ShopContext';

type DayOff = { id: string; date_from: string; date_to: string; reason: string | null };

// Вихідні дні: відпустка, ремонт тощо (один день або діапазон)
export function DaysOff() {
  const shop = useShop();
  const t = useAdminT();
  const { lang } = useLang();
  const supabase = useMemo(() => createClient(), []);
  const today = todayIn(shop.timezone);
  const [list, setList] = useState<DayOff[] | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from('days_off').select('id, date_from, date_to, reason')
      .eq('shop_id', shop.id).gte('date_to', today).order('date_from');
    setList((data ?? []) as DayOff[]);
  }, [supabase, shop.id, today]);

  useEffect(() => { load(); }, [load]);

  async function remove(id: string) {
    await supabase.from('days_off').delete().eq('id', id);
    load();
  }

  const fmt = (d: string) => new Intl.DateTimeFormat(locale(lang), { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(dayDate(d));

  return (
    <>
      <p className="hint small" style={{ marginBottom: 10 }}>{t('daysOffHint')}</p>
      <div className="list">
        {list === null ? <p className="hint">{t('loading')}</p>
          : list.length === 0 ? <p className="hint">{t('noDaysOff')}</p>
          : list.map((o) => (
            <div key={o.id} className="item">
              <div className="body">
                <b>{o.reason || t('offDefault')}</b>
                <div className="meta">{fmt(o.date_from)}{o.date_to !== o.date_from && ` – ${fmt(o.date_to)}`}</div>
              </div>
              <div className="itemAct">
                <button type="button" className="danger" onClick={() => remove(o.id)}>{t('remove')}</button>
              </div>
            </div>
          ))}
      </div>
      <div className="addRow">
        <button className="btnSm" type="button" onClick={() => setAdding(true)}>{t('addDayOff')}</button>
      </div>
      {adding && <DayOffSheet shopId={shop.id} today={today} onClose={() => setAdding(false)}
                              onSaved={() => { setAdding(false); load(); }} />}
    </>
  );
}

function DayOffSheet({ shopId, today, onClose, onSaved }: {
  shopId: string; today: string; onClose: () => void; onSaved: () => void;
}) {
  const t = useAdminT();
  const [from, setFrom] = useState(addDays(today, 7));
  const [to, setTo] = useState(addDays(today, 7));
  const [reason, setReason] = useState(t('offDefault'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!from || !to || to < from) { setError(t('errDates')); return; }
    setBusy(true);
    const { error: err } = await createClient().from('days_off')
      .insert({ shop_id: shopId, date_from: from, date_to: to, reason: reason.trim() || null });
    setBusy(false);
    if (err) { setError(t('errGeneric')); return; }
    onSaved();
  }

  return (
    <Sheet title={t('newDayOff')} onClose={onClose}>
      <div className="row2">
        <div>
          <label className="lbl" htmlFor="oFrom">{t('dateFrom')}</label>
          <input className="field" id="oFrom" type="date" min={today} value={from}
                 onChange={(e) => { setFrom(e.target.value); if (e.target.value > to) setTo(e.target.value); }} />
        </div>
        <div>
          <label className="lbl" htmlFor="oTo">{t('dateTo')}</label>
          <input className="field" id="oTo" type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <label className="lbl" htmlFor="oReason">{t('reason')}</label>
      <input className="field" id="oReason" maxLength={80} value={reason} onChange={(e) => setReason(e.target.value)} />
      {error && <p className="err">{error}</p>}
      <div className="sheetBtns">
        <button className="cta" type="button" disabled={busy} onClick={save}>{busy ? t('saving') : t('save')}</button>
        <button className="ghost" type="button" onClick={onClose}>{t('close')}</button>
      </div>
    </Sheet>
  );
}