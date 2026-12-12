'use client';
import { useMemo, useRef, useState } from 'react';
import { useAdminT } from '@/lib/admin-i18n';
import { buildThemes, extractColors, loadImage, type ThemeKey } from '@/lib/palette';
import { themeVars } from '@/lib/format';
import { useShop } from '../ShopContext';

const NAMES: Record<ThemeKey, 'themeLight' | 'themeDark' | 'themeBold'> = {
  light: 'themeLight', dark: 'themeDark', bold: 'themeBold',
};

// Автопідбір кольорів: беремо фірмовий колір з логотипа або фото і пропонуємо 3 готові теми
export function AutoThemes({ primary, bg, onPick }: {
  primary: string;
  bg: string;
  onPick: (primary: string, bg: string) => void;
}) {
  const shop = useShop();
  const t = useAdminT();
  const file = useRef<HTMLInputElement>(null);
  const [base, setBase] = useState(shop.primary_color);
  const [found, setFound] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const themes = useMemo(() => buildThemes(base), [base]);

  async function fromImage(src: string) {
    setBusy(true);
    setError(false);
    try {
      const colors = extractColors(await loadImage(src));
      if (!colors.length) throw new Error('no colors');
      setFound(colors);
      setBase(colors[0]);
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  function fromFile(f: File) {
    const url = URL.createObjectURL(f);
    fromImage(url).finally(() => URL.revokeObjectURL(url));
    if (file.current) file.current.value = '';
  }

  return (
    <div className="autoBox">
      <div className="autoBtns">
        {shop.logo_url && (
          <button className="btnSm" type="button" disabled={busy} onClick={() => fromImage(shop.logo_url!)}>
            {t('fromLogo')}
          </button>
        )}
        <label className="btnSm" style={{ cursor: 'pointer' }}>
          {t('fromPhoto')}
          <input ref={file} type="file" accept="image/*" hidden disabled={busy}
                 onChange={(e) => { const f = e.target.files?.[0]; if (f) fromFile(f); }} />
        </label>
      </div>

      {found.length > 0 && (
        <div className="found">
          <span>{t('foundColors')}</span>
          {found.map((c) => (
            <button key={c} type="button" className="dot" style={{ background: c }} title={c}
                    aria-pressed={c === base} onClick={() => setBase(c)} />
          ))}
        </div>
      )}
      {error && <p className="err">{t('errImage')}</p>}

      <div className="themes">
        {themes.map((th) => {
          const on = th.primary.toLowerCase() === primary.toLowerCase() && th.bg.toLowerCase() === bg.toLowerCase();
          return (
            <button key={th.key} type="button" className="theme" aria-pressed={on}
                    style={themeVars({ primary_color: th.primary, bg_color: th.bg })}
                    onClick={() => onPick(th.primary, th.bg)}>
              <b>{t(NAMES[th.key])}</b>
              <span className="tLine" />
              <span className="tLine short" />
              <span className="tBtn">{on ? '✓' : t('previewBtn')}</span>
            </button>
          );
        })}
      </div>
      <p className="hint small">{t('autoHint')}</p>
    </div>
  );
}