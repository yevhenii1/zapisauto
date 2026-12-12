'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { Logo } from '@/components/ShopHeader';
import { useShop } from '../ShopContext';
import { LogoBuilder } from './LogoBuilder';

const SIZE = 512; // логотип зберігаємо квадратом 512×512 — підходить і для іконки на телефоні

// Обрізаємо картинку до квадрата по центру і зменшуємо до 512×512 PNG
async function toSquarePng(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const k = Math.max(SIZE / img.width, SIZE / img.height);
    const w = img.width * k, h = img.height * k;
    canvas.getContext('2d')!.drawImage(img, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Логотип: файл іде в сховище Supabase (бакет logos/<id майстерні>/logo.png)
export function LogoCard() {
  const shop = useShop();
  const t = useAdminT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [building, setBuilding] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    setError(false);
    try {
      const supabase = createClient();
      const path = `${shop.id}/logo.png`;
      const blob = await toSquarePng(file);
      const { error: upErr } = await supabase.storage.from('logos')
        .upload(path, blob, { upsert: true, contentType: 'image/png', cacheControl: '3600' });
      if (upErr) throw upErr;
      // ?v=… змушує браузери завантажити новий файл, а не показувати старий з кешу
      const url = `${supabase.storage.from('logos').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      const { error: dbErr } = await supabase.from('shops').update({ logo_url: url }).eq('id', shop.id);
      if (dbErr) throw dbErr;
      router.refresh();
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  async function remove() {
    setBusy(true);
    const supabase = createClient();
    await supabase.storage.from('logos').remove([`${shop.id}/logo.png`]);
    await supabase.from('shops').update({ logo_url: null, brand_font: null }).eq('id', shop.id);
    setBusy(false);
    router.refresh();
  }

  if (building) {
    return <div className="card"><LogoBuilder onClose={() => setBuilding(false)} /></div>;
  }

  return (
    <div className="card">
      <div className="logoRow">
        <Logo shop={shop} size={72} />
        <div className="stack" style={{ flex: 1, minWidth: 180 }}>
          <label className="btnSm" style={{ textAlign: 'center', cursor: 'pointer' }}>
            {busy ? t('uploading') : shop.logo_url ? t('changeLogo') : t('upload')}
            <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy}
                   onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
          </label>
          <button className="btnSm" type="button" disabled={busy} onClick={() => setBuilding(true)}>
            ✦ {t('lbOpen')}
          </button>
          {shop.logo_url && (
            <button className="btnSm danger" type="button" disabled={busy} onClick={remove}>{t('removeLogo')}</button>
          )}
        </div>
      </div>
      <p className="hint small" style={{ marginTop: 10 }}>{t('logoHint')}</p>
      {error && <p className="err">{t('errLogo')}</p>}
    </div>
  );
}