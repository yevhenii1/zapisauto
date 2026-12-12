'use client';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT, type AdminKey } from '@/lib/admin-i18n';
import { calendarSeason, SEASON_TINT } from '@/lib/season';
import type { Season, Service } from '@/lib/types';
import { useShop } from '../ShopContext';

const OPTIONS: Season[] = ['off', 'auto', 'winter', 'spring', 'summer', 'autumn'];
const ICON: Record<Season, string> = { off: '—', auto: '↻', winter: '❄', spring: '❀', summer: '☀', autumn: '❦' };

// Сезонне оформлення: ледь помітний відтінок, деталі в шапці й сезонна послуга першою
export function SeasonCard() {
  const shop = useShop();
  const t = useAdminT();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [season, setSeason] = useState<Season>(shop.season);
  const [svcId, setSvcId] = useState(shop.season_service_id ?? '');
  const [services, setServices] = useState<Pick<Service, 'id' | 'name'>[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'saved' | 'error' | null>(null);

  useEffect(() => {
    supabase.from('services').select('id, name').eq('shop_id', shop.id).eq('active', true)
      .order('position').order('created_at')
      .then(({ data }) => setServices(data ?? []));
  }, [supabase, shop.id]);

  const now = calendarSeason(shop.timezone);
  const changed = season !== shop.season || svcId !== (shop.season_service_id ?? '');

  async function save() {
    setBusy(true);
    const { error } = await supabase.from('shops')
      .update({ season, season_service_id: season === 'off' ? null : svcId || null }).eq('id', shop.id);
    setBusy(false);
    setStatus(error ? 'error' : 'saved');
    if (!error) router.refresh();
  }

  return (
    <div className="card">
      <div className="seasons">
        {OPTIONS.map((s) => (
          <button key={s} type="button" aria-pressed={season === s}
                  style={s !== 'off' && s !== 'auto' ? { color: SEASON_TINT[s] } : undefined}
                  onClick={() => { setSeason(s); setStatus(null); }}>
            <span aria-hidden="true">{ICON[s]}</span>
            <b>{t(`season_${s}` as AdminKey)}</b>
          </button>
        ))}
      </div>
      {season === 'auto' && (
        <p className="hint small" style={{ marginTop: 8 }}>
          {t('seasonNow')} <b>{t(`season_${now}` as AdminKey).toLowerCase()}</b>. {t('seasonAutoHint')}
        </p>
      )}

      {season !== 'off' && (
        <>
          <label className="lbl" htmlFor="lSeasonSvc">{t('seasonSvc')}</label>
          <select className="field" id="lSeasonSvc" value={svcId}
                  onChange={(e) => { setSvcId(e.target.value); setStatus(null); }}>
            <option value="">{t('seasonSvcNone')}</option>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <p className="hint small" style={{ marginTop: 6 }}>{t('seasonSvcHint')}</p>
        </>
      )}

      {status === 'error' && <p className="err">{t('errGeneric')}</p>}
      <div style={{ height: 12 }} />
      <button className="cta" type="button" disabled={busy || !changed} onClick={save}>
        {busy ? t('saving') : status === 'saved' && !changed ? `✓ ${t('saved')}` : t('save')}
      </button>
    </div>
  );
}