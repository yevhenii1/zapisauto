'use client';
import { useEffect, useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { useLang } from '@/lib/i18n';
import { dayDate, locale, todayIn } from '@/lib/format';
import { upcomingHolidays } from '@/lib/holidays';
import { useShop } from '../ShopContext';

// Державні свята на рік уперед. За замовчуванням СТО в свята зачинене;
// галочка «Працюємо» відкриває запис на цей день.
export function Holidays() {
  const shop = useShop();
  const t = useAdminT();
  const { lang } = useLang();
  const supabase = useMemo(() => createClient(), []);
  const holidays = useMemo(() => upcomingHolidays(todayIn(shop.timezone)), [shop.timezone]);
  const [working, setWorking] = useState<Set<string> | null>(null);

  useEffect(() => {
    supabase.from('open_holidays').select('day').eq('shop_id', shop.id)
      .then(({ data }) => setWorking(new Set(((data ?? []) as { day: string }[]).map((x) => x.day))));
  }, [supabase, shop.id]);

  async function toggle(day: string, on: boolean) {
    setWorking((w) => { const n = new Set(w); if (on) n.add(day); else n.delete(day); return n; });
    if (on) await supabase.from('open_holidays').insert({ shop_id: shop.id, day });
    else await supabase.from('open_holidays').delete().eq('shop_id', shop.id).eq('day', day);
  }

  const fmt = (d: string) => new Intl.DateTimeFormat(locale(lang), { weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(dayDate(d));

  return (
    <>
      <p className="hint small" style={{ marginBottom: 10 }}>{t('holidaysHint')}</p>
      <div className="list">
        {working === null ? <p className="hint">{t('loading')}</p> : holidays.map((h) => (
          <label key={h.day} className="item holiday">
            <div className="body">
              <b>{h.name}</b>
              <div className="meta">{fmt(h.day)}</div>
            </div>
            <span className="small muted">{t('weWork')}</span>
            <input type="checkbox" checked={working.has(h.day)} onChange={(e) => toggle(h.day, e.target.checked)} />
          </label>
        ))}
      </div>
    </>
  );
}