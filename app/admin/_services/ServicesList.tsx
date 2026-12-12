'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { durationLabel } from '@/lib/format';
import type { Service } from '@/lib/types';
import { useShop } from '../ShopContext';
import { ServiceSheet } from './ServiceSheet';

// Розділ «Послуги»: список, порядок, приховати/показати, додати/змінити
export function ServicesList() {
  const shop = useShop();
  const t = useAdminT();
  const supabase = useMemo(() => createClient(), []);
  const [services, setServices] = useState<Service[] | null>(null);
  const [editing, setEditing] = useState<Service | 'new' | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await supabase.from('services').select('*').eq('shop_id', shop.id)
      .order('position').order('created_at');
    setServices((data ?? []) as Service[]);
  }, [supabase, shop.id]);

  useEffect(() => { load(); }, [load]);

  // Переставити послугу на одну позицію вгору (-1) або вниз (+1)
  async function move(index: number, dir: -1 | 1) {
    if (!services) return;
    const list = [...services];
    [list[index], list[index + dir]] = [list[index + dir], list[index]];
    setServices(list);               // одразу показуємо новий порядок
    setBusy(true);
    // зберігаємо позицію 0, 1, 2… лише тим, у кого вона змінилася
    await Promise.all(list.map((s, i) => s.position === i ? null
      : supabase.from('services').update({ position: i }).eq('id', s.id)));
    setBusy(false);
    load();
  }

  async function toggle(s: Service) {
    setBusy(true);
    await supabase.from('services').update({ active: !s.active }).eq('id', s.id);
    setBusy(false);
    load();
  }

  const tt = t as (k: string) => string;
  const nextPosition = services?.length ? Math.max(...services.map((s) => s.position)) + 1 : 0;

  return (
    <>
      <div className="addRow">
        <button className="btnSm" type="button" onClick={() => setEditing('new')}>{t('svcAdd')}</button>
      </div>

      <div className="list">
        {services === null ? <p className="hint">{t('loading')}</p>
          : services.length === 0 ? <p className="card">{t('noSvcYet')}</p>
          : services.map((s, i) => (
            <div key={s.id} className={`item${s.active ? '' : ' dim'}`}>
              <div className="ord">
                <button type="button" aria-label={t('moveUp')} disabled={busy || i === 0} onClick={() => move(i, -1)}>▲</button>
                <button type="button" aria-label={t('moveDown')} disabled={busy || i === services.length - 1} onClick={() => move(i, 1)}>▼</button>
              </div>
              <div className="body">
                <b>{s.name}</b>
                <div className="meta">
                  {durationLabel(s.duration_min, tt)}
                  {s.price_from != null && ` · ${t('from_')} ${Number(s.price_from)} zł`}
                </div>
                {(s.asks_parts || !s.active) && (
                  <div className="tags">
                    {!s.active && <span className="tag">{t('hidden')}</span>}
                    {s.asks_parts && <span className="tag">{t('withParts')}</span>}
                  </div>
                )}
              </div>
              <div className="itemAct">
                <button type="button" onClick={() => setEditing(s)}>{t('edit')}</button>
                <button type="button" disabled={busy} onClick={() => toggle(s)}>{s.active ? t('hide') : t('show')}</button>
              </div>
            </div>
          ))}
      </div>

      <p className="hint small" style={{ marginTop: 12 }}>{t('svcNote')}</p>

      {editing && (
        <ServiceSheet
          shopId={shop.id}
          service={editing === 'new' ? null : editing}
          nextPosition={nextPosition}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
    </>
  );
}