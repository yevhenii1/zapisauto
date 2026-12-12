'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { dayLong } from '@/lib/format';
import { useLang } from '@/lib/i18n';
import { zonedTimeToUtc } from '@/lib/tz';
import { Sheet } from '@/components/Sheet';

// Блокування годин: обід, перерва, авто без запису. У цей час клієнти не зможуть записатися.
export function BlockSheet({ shopId, tz, day, onClose, onSaved }: {
  shopId: string; tz: string; day: string; onClose: () => void; onSaved: () => void;
}) {
  const t = useAdminT();
  const { lang } = useLang();
  const [from, setFrom] = useState('13:00');
  const [to, setTo] = useState('14:00');
  const [reason, setReason] = useState(t('blockDefault'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (to <= from) { setError(t('errTime')); return; }
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().from('time_blocks').insert({
      shop_id: shopId,
      starts_at: zonedTimeToUtc(day, from, tz).toISOString(),
      ends_at: zonedTimeToUtc(day, to, tz).toISOString(),
      reason: reason.trim() || null,
    });
    setBusy(false);
    if (err) { setError(t('errGeneric')); return; }
    onSaved();
  }

  return (
    <Sheet title={t('newBlock')} onClose={onClose}>
      <p className="hint" style={{ textTransform: 'capitalize' }}>{dayLong(day, lang)}</p>
      <div className="row2">
        <div>
          <label className="lbl" htmlFor="bFrom">{t('from')}</label>
          <input className="field" id="bFrom" type="time" step={900} value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="lbl" htmlFor="bTo">{t('to')}</label>
          <input className="field" id="bTo" type="time" step={900} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <label className="lbl" htmlFor="bReason">{t('reason')}</label>
      <input className="field" id="bReason" maxLength={80} value={reason} onChange={(e) => setReason(e.target.value)} />

      {error && <p className="err">{error}</p>}
      <div className="sheetBtns">
        <button className="cta" type="button" disabled={busy} onClick={save}>{busy ? t('saving') : t('save')}</button>
        <button className="ghost" type="button" onClick={onClose}>{t('close')}</button>
      </div>
    </Sheet>
  );
}
