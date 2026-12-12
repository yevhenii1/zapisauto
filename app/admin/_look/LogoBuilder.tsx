'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { BRAND_FONTS, BRAND_FONT_KEYS } from '@/lib/fonts';
import { DEFAULT_EMBLEM, EMBLEMS, iconSvg, svgToPng, type EmblemKey, type IconStyle } from '@/lib/emblems';
import type { BrandFont } from '@/lib/types';
import { useShop } from '../ShopContext';

const STYLES: IconStyle[] = ['solid', 'light', 'dark'];

// Конструктор логотипа без ШІ: значок з набору + назва фірмовим шрифтом, 3 варіанти на вибір
export function LogoBuilder({ onClose }: { onClose: () => void }) {
  const shop = useShop();
  const t = useAdminT();
  const router = useRouter();
  const [emblem, setEmblem] = useState<EmblemKey>(DEFAULT_EMBLEM[shop.business_type]);
  const [round, setRound] = useState(0);
  const [chosen, setChosen] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  // Кожен «раунд» дає нові поєднання шрифту та стилю іконки
  const variants = STYLES.map((_, i) => ({
    style: STYLES[(i + round) % STYLES.length],
    font: BRAND_FONT_KEYS[(i + round * 2) % BRAND_FONT_KEYS.length] as BrandFont,
  }));
  const v = variants[chosen];

  async function save() {
    setBusy(true);
    setError(false);
    try {
      const supabase = createClient();
      const path = `${shop.id}/logo.png`;
      const blob = await svgToPng(iconSvg(emblem, v.style, shop.primary_color));
      const { error: upErr } = await supabase.storage.from('logos')
        .upload(path, blob, { upsert: true, contentType: 'image/png', cacheControl: '3600' });
      if (upErr) throw upErr;
      const url = `${supabase.storage.from('logos').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      const { error: dbErr } = await supabase.from('shops')
        .update({ logo_url: url, brand_font: v.font }).eq('id', shop.id);
      if (dbErr) throw dbErr;
      router.refresh();
      onClose();
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="builder">
      <label className="lbl" style={{ marginTop: 0 }}>{t('lbEmblem')}</label>
      <div className="emblems">
        {(Object.keys(EMBLEMS) as EmblemKey[]).map((k) => (
          <button key={k} type="button" aria-pressed={emblem === k} aria-label={k} onClick={() => setEmblem(k)}>
            <svg viewBox="0 0 64 64" width="28" height="28" fill="currentColor"
                 dangerouslySetInnerHTML={{ __html: EMBLEMS[k] }} />
          </button>
        ))}
      </div>

      <div className="lbHead">
        <label className="lbl">{t('lbPick')}</label>
        <button className="btnSm" type="button" onClick={() => { setRound((r) => r + 1); setChosen(0); }}>
          ↻ {t('lbMore')}
        </button>
      </div>
      <div className="lbVariants">
        {variants.map((x, i) => (
          <button key={`${round}-${i}`} type="button" className="lbVar" aria-pressed={chosen === i} onClick={() => setChosen(i)}>
            <span className="lbIcon" dangerouslySetInnerHTML={{ __html: iconSvg(emblem, x.style, shop.primary_color, 56) }} />
            <span className="lbText">
              <b style={{ fontFamily: BRAND_FONTS[x.font].family }}>{shop.name}</b>
              <small>{BRAND_FONTS[x.font].label}</small>
            </span>
          </button>
        ))}
      </div>
      <p className="hint small" style={{ marginTop: 8 }}>{t('lbHint')}</p>

      {error && <p className="err">{t('errLogo')}</p>}
      <div style={{ height: 12 }} />
      <button className="cta" type="button" disabled={busy} onClick={save}>
        {busy ? t('uploading') : t('lbSave')}
      </button>
      <button className="btnSm" type="button" disabled={busy} onClick={onClose} style={{ width: '100%', marginTop: 8 }}>
        {t('cancel')}
      </button>
    </div>
  );
}