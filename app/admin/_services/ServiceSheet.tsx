'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { durationLabel } from '@/lib/format';
import type { Service } from '@/lib/types';
import { Sheet } from '@/components/Sheet';

// Варіанти тривалості в хвилинах
const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300, 360, 480];

// Форма нової послуги або зміни наявної (service = null → нова)
export function ServiceSheet({ shopId, service, nextPosition, onClose, onSaved }: {
  shopId: string; service: Service | null; nextPosition: number; onClose: () => void; onSaved: () => void;
}) {
  const t = useAdminT();
  const [name, setName] = useState(service?.name ?? '');
  const [duration, setDuration] = useState(service?.duration_min ?? 60);
  const [price, setPrice] = useState(service?.price_from != null ? String(Number(service.price_from)) : '');
  const [asksParts, setAsksParts] = useState(service?.asks_parts ?? false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Якщо в послуги нестандартна тривалість, теж показуємо її у списку
  const options = DURATIONS.includes(duration) ? DURATIONS : [...DURATIONS, duration].sort((a, b) => a - b);

  async function save() {
    if (name.trim().length < 2) { setError(t('errName')); return; }
    setBusy(true);
    setError(null);
    const values = {
      name: name.trim(),
      duration_min: duration,
      price_from: price.trim() === '' ? null : Math.max(0, Number(price.replace(',', '.')) || 0),
      asks_parts: asksParts,
    };
    const supabase = createClient();
    const { error: err } = service
      ? await supabase.from('services').update(values).eq('id', service.id)
      : await supabase.from('services').insert({ ...values, shop_id: shopId, position: nextPosition });
    setBusy(false);
    if (err) { setError(t('errGeneric')); return; }
    onSaved();
  }

  return (
    <Sheet title={service ? t('svcEdit') : t('svcNew')} onClose={onClose}>
      <label className="lbl" htmlFor="sName">{t('svcName')}</label>
      <input className="field" id="sName" maxLength={80} value={name} onChange={(e) => setName(e.target.value)}
             placeholder="Wymiana oleju i filtrów" />

      <div className="row2">
        <div>
          <label className="lbl" htmlFor="sDur">{t('svcDur')}</label>
          <select className="field" id="sDur" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
            {options.map((m) => <option key={m} value={m}>{durationLabel(m, t as (k: string) => string)}</option>)}
          </select>
        </div>
        <div>
          <label className="lbl" htmlFor="sPrice">{t('svcPrice')}</label>
          <input className="field" id="sPrice" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
        </div>
      </div>
      <p className="hint small" style={{ marginTop: 6 }}>{t('svcPriceHint')}</p>

      <label className="check">
        <input type="checkbox" checked={asksParts} onChange={(e) => setAsksParts(e.target.checked)} />
        <span><b style={{ color: 'var(--ink)' }}>{t('svcParts')}</b><br />{t('svcPartsHint')}</span>
      </label>

      {error && <p className="err">{error}</p>}
      <div className="sheetBtns">
        <button className="cta" type="button" disabled={busy} onClick={save}>{busy ? t('saving') : t('save')}</button>
        <button className="ghost" type="button" onClick={onClose}>{t('close')}</button>
      </div>
    </Sheet>
  );
}