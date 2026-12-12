'use client';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { useLang } from '@/lib/i18n';
import { locale } from '@/lib/format';
import { useShop } from '../ShopContext';

type Row = { open: boolean; opens: string; closes: string };
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // пн … нд (0 = неділя, як у базі)

// Години роботи по днях тижня
export function WeekHours() {
  const shop = useShop();
  const t = useAdminT();
  const { lang } = useLang();
  const supabase = useMemo(() => createClient(), []);
  const [rows, setRows] = useState<Record<number, Row> | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'saved' | 'error' | 'badHours' | null>(null);

  useEffect(() => {
    supabase.from('working_hours').select('weekday, opens, closes').eq('shop_id', shop.id).then(({ data }) => {
      const r: Record<number, Row> = {};
      for (const d of ORDER) r[d] = { open: false, opens: '08:00', closes: '17:00' };
      for (const h of (data ?? []) as { weekday: number; opens: string; closes: string }[]) {
        r[h.weekday] = { open: true, opens: h.opens.slice(0, 5), closes: h.closes.slice(0, 5) };
      }
      setRows(r);
    });
  }, [supabase, shop.id]);

  // Назва дня тижня мовою інтерфейсу (2026-11-01 — неділя, далі додаємо дні)
  const dayName = (d: number, weekday: 'long' | 'short' = 'long') =>
    new Intl.DateTimeFormat(locale(lang), { weekday, timeZone: 'UTC' })
      .format(new Date(Date.UTC(2026, 10, 1 + d, 12))).replace('.', '');

  function update(d: number, patch: Partial<Row>) {
    setRows((r) => r && { ...r, [d]: { ...r[d], ...patch } });
    setStatus(null);
  }

  async function save() {
    if (!rows) return;
    const open = ORDER.filter((d) => rows[d].open);
    if (open.some((d) => rows[d].closes <= rows[d].opens)) { setStatus('badHours'); return; }
    setBusy(true);
    const closed = ORDER.filter((d) => !rows[d].open);
    const [up, del] = await Promise.all([
      open.length ? supabase.from('working_hours').upsert(
        open.map((d) => ({ shop_id: shop.id, weekday: d, opens: rows[d].opens, closes: rows[d].closes })),
        { onConflict: 'shop_id,weekday' }) : Promise.resolve({ error: null }),
      closed.length ? supabase.from('working_hours').delete().eq('shop_id', shop.id).in('weekday', closed)
        : Promise.resolve({ error: null }),
    ]);
    setBusy(false);
    setStatus(up.error || del.error ? 'error' : 'saved');
  }

  if (!rows) return <p className="hint">{t('loading')}</p>;

  return (
    <div className="card">
      <p className="hint small" style={{ marginBottom: 10 }}>{t('weekHint')}</p>
      <div className="wk">
        {ORDER.map((d) => (
          <div key={d} className="wkRow">
            <label>
              <input type="checkbox" checked={rows[d].open} onChange={(e) => update(d, { open: e.target.checked })} />
              <span className="dName long">{dayName(d)}</span>
              <span className="dName short">{dayName(d, 'short')}</span>
            </label>
            {rows[d].open ? (
              <span className="wkTimes">
                <input type="time" step={900} value={rows[d].opens} aria-label={`${dayName(d)} ${t('from')}`}
                  onChange={(e) => update(d, { opens: e.target.value })} />
                <span>–</span>
                <input type="time" step={900} value={rows[d].closes} aria-label={`${dayName(d)} ${t('to')}`}
                  onChange={(e) => update(d, { closes: e.target.value })} />
              </span>
            ) : <span className="muted small">{t('closedLbl')}</span>}
          </div>
        ))}
      </div>
      {status === 'badHours' && <p className="err">{t('errHours')}</p>}
      {status === 'error' && <p className="err">{t('errGeneric')}</p>}
      <div style={{ height: 12 }} />
      <button className="cta" type="button" disabled={busy} onClick={save}>
        {busy ? t('saving') : status === 'saved' ? `✓ ${t('saved')}` : t('save')}
      </button>
    </div>
  );
}