'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT, type AdminKey } from '@/lib/admin-i18n';
import { useShop } from '../ShopContext';

// Правила запису: станції, перерва, за скільки годин і на скільки днів наперед
export function RulesCard() {
  const shop = useShop();
  const t = useAdminT();
  const router = useRouter();
  const [stations, setStations] = useState(shop.stations);
  const [buffer, setBuffer] = useState(shop.buffer_min);
  const [notice, setNotice] = useState(shop.min_notice_hours);
  const [ahead, setAhead] = useState(shop.max_days_ahead);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'saved' | 'error' | null>(null);

  async function save() {
    setBusy(true);
    const { error } = await createClient().from('shops').update({
      stations, buffer_min: buffer, min_notice_hours: notice, max_days_ahead: ahead,
    }).eq('id', shop.id);
    setBusy(false);
    setStatus(error ? 'error' : 'saved');
    if (!error) router.refresh();   // оновлюємо дані майстерні в усій панелі
  }

  // Один рядок правила: назва, підказка і список варіантів
  const rule = (id: string, label: AdminKey, hint: AdminKey, value: number, set: (v: number) => void,
                options: number[], unit: string) => (
    <div className="rule">
      <label className="lbl" htmlFor={id}>{t(label)}</label>
      <select className="field" id={id} value={value} onChange={(e) => { set(Number(e.target.value)); setStatus(null); }}>
        {options.map((o) => <option key={o} value={o}>{o} {unit}</option>)}
      </select>
      <p className="hint small">{t(hint)}</p>
    </div>
  );

  return (
    <div className="card">
      <div className="rules">
        {rule('rSt', 'stations', 'stationsHint', stations, setStations, [1, 2, 3, 4, 5, 6, 8, 10], '')}
        {rule('rBuf', 'buffer', 'bufferHint', buffer, setBuffer, [0, 5, 10, 15, 20, 30, 45, 60], t('min'))}
        {rule('rNot', 'notice', 'noticeHint', notice, setNotice, [0, 1, 2, 3, 4, 6, 12, 24, 48], `${t('h')} ${t('before')}`)}
        {rule('rAh', 'ahead', 'aheadHint', ahead, setAhead, [7, 14, 21, 30, 45, 60, 90], t('days'))}
      </div>
      {status === 'error' && <p className="err">{t('errGeneric')}</p>}
      <div style={{ height: 12 }} />
      <button className="cta" type="button" disabled={busy} onClick={save}>
        {busy ? t('saving') : status === 'saved' ? `✓ ${t('saved')}` : t('save')}
      </button>
    </div>
  );
}