'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { themeVars } from '@/lib/format';
import { Logo } from '@/components/ShopHeader';
import { useShop } from '../ShopContext';
import { AutoThemes } from './AutoThemes';

const PRIMARY = ['#4A7C3F', '#3A6EA5', '#A63D40', '#D9A21B', '#6E4E8A'];
const BACKGROUNDS = ['', '#E9ECEE', '#FFFFFF', '#0E2A47', '#1C2024']; // '' = автоматичний (світлий/темний)

// Кольори сторінки: кнопки й фон, з попереднім переглядом
export function ColorsCard() {
  const shop = useShop();
  const t = useAdminT();
  const router = useRouter();
  const [primary, setPrimary] = useState(shop.primary_color);
  const [bg, setBg] = useState(shop.bg_color ?? '');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'saved' | 'error' | null>(null);

  const changed = primary !== shop.primary_color || bg !== (shop.bg_color ?? '');

  async function save() {
    setBusy(true);
    const { error } = await createClient().from('shops')
      .update({ primary_color: primary, bg_color: bg || null }).eq('id', shop.id);
    setBusy(false);
    setStatus(error ? 'error' : 'saved');
    if (!error) router.refresh();
  }

  const pick = (set: (v: string) => void) => (v: string) => { set(v); setStatus(null); };

  return (
    <div className="card">
      <label className="lbl" style={{ marginTop: 0 }}>{t('autoT')}</label>
      <AutoThemes primary={primary} bg={bg}
                  onPick={(p, b) => { setPrimary(p); setBg(b); setStatus(null); }} />

      <label className="lbl">{t('btnColor')}</label>
      <div className="swatches">
        {PRIMARY.map((c) => (
          <button key={c} type="button" className="sw" style={{ background: c }} aria-label={c}
                  aria-pressed={primary.toLowerCase() === c.toLowerCase()} onClick={() => pick(setPrimary)(c)} />
        ))}
        <label className="own">
          <input type="color" value={primary} onChange={(e) => pick(setPrimary)(e.target.value.toUpperCase())} />
          {t('own')}
        </label>
      </div>

      <label className="lbl">{t('bgColor')}</label>
      <div className="swatches">
        {BACKGROUNDS.map((c) => (
          <button key={c || 'auto'} type="button" className={`sw${c ? '' : ' auto'}`} style={c ? { background: c } : undefined}
                  aria-label={c || t('auto')} title={c || t('auto')}
                  aria-pressed={bg.toLowerCase() === c.toLowerCase()} onClick={() => pick(setBg)(c)} />
        ))}
        <label className="own">
          <input type="color" value={bg || '#E9ECEE'} onChange={(e) => pick(setBg)(e.target.value.toUpperCase())} />
          {t('own')}
        </label>
      </div>

      {/* Попередній перегляд: як виглядатиме шапка й кнопка на сторінці клієнта */}
      <label className="lbl">{t('previewT')}</label>
      <div className="preview" style={themeVars({ primary_color: primary, bg_color: bg || null })}>
        <div className="shop">
          <Logo shop={shop} size={44} />
          <b>{shop.name}</b>
        </div>
        <div className="cta" style={{ marginTop: 12, fontSize: 18 }}>{t('previewBtn')}</div>
      </div>

      {status === 'error' && <p className="err">{t('errGeneric')}</p>}
      <div style={{ height: 12 }} />
      <button className="cta" type="button" disabled={busy || (!changed && status !== 'saved')} onClick={save}>
        {busy ? t('saving') : status === 'saved' && !changed ? `✓ ${t('saved')}` : t('save')}
      </button>
    </div>
  );
}